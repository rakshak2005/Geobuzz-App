import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart' as fb;
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:dio/dio.dart';

import '../../../core/config/api_config.dart';
import '../../../firebase_options.dart';

// ============================================================================
// GEOBUZZ PREMIUM REDESIGN — [PREMIUM] authentication reliability
//
// Fixes covered here:
//  • Real "Remember me" behaviour (no silent session persistence).
//  • Token validation on launch, so an expired token no longer leaves the app
//    in a broken authenticated state.
//  • Google Sign-In no longer silently falls back to a fake account when the
//    popup is blocked/cancelled. It now sends the verified Firebase ID token
//    to the backend.
//  • Human-readable errors for timeouts, offline devices, bad credentials and
//    misconfigured Google OAuth domains.
//  • Passwords are never trimmed (leading/trailing spaces are legal).
//
// Search for "[PREMIUM]" to find every change in this file.
// ============================================================================
class AuthProvider extends ChangeNotifier {
  static const String _tokenKey = 'jwt_auth_token';
  static const String _userKey = 'auth_user_name';
  static const String _emailKey = 'auth_user_email';
  static const String _googleRedirectKey = 'auth_google_redirect';
  static const String _googleRememberKey = 'auth_google_remember';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  late final Dio _dio;

  bool _isAuthenticated = false;
  String? _userName;
  String? _userEmail;
  String? _token;
  bool _isLoading = false;
  String? _authError;
  bool _warmUpStarted = false;

  bool get isAuthenticated => _isAuthenticated;
  String? get userName => _userName;
  String? get userEmail => _userEmail;
  String? get token => _token;
  bool get isLoading => _isLoading;
  String? get authError => _authError;

  AuthProvider() {
    // [PREMIUM] Hosted backends on free tiers can take ~30-50 s to wake from
    // sleep. A 12 s timeout aborted the login before the server came back, and
    // the browser surfaced that as a misleading "blocked by CORS policy" error.
    _dio = Dio(BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(seconds: 45),
      sendTimeout: const Duration(seconds: 45),
      headers: const {'Content-Type': 'application/json'},
    ));
  }

  /// [PREMIUM] Best-effort wake-up ping fired as soon as the sign-in screen
  /// appears, so the API is likely awake by the time the visitor submits.
  Future<void> warmUpServer() async {
    if (_warmUpStarted) return;
    _warmUpStarted = true;
    try {
      // A plain GET with no Content-Type header stays a CORS "simple request"
      // (no preflight) when calling the API cross-origin directly.
      final healthDio = Dio(BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 45),
      ));
      await healthDio.get(
        '/health',
        options: Options(validateStatus: (_) => true),
      );
    } catch (_) {
      // Allow a later attempt if the first ping failed (e.g. offline).
      _warmUpStarted = false;
    }
  }

  /// [PREMIUM] Retry once when the connection itself fails (cold start, edge
  /// proxy hiccup), but never retry a request the server actually answered.
  Future<Response<dynamic>> _postWithRetry(
    String path,
    Map<String, dynamic> data,
  ) async {
    try {
      return await _dio.post(path, data: data);
    } on DioException catch (e) {
      final transient = e.response == null &&
          (e.type == DioExceptionType.connectionError ||
              e.type == DioExceptionType.connectionTimeout ||
              e.type == DioExceptionType.sendTimeout ||
              e.type == DioExceptionType.receiveTimeout);
      if (!transient) rethrow;
      await Future.delayed(const Duration(milliseconds: 1200));
      return _dio.post(path, data: data);
    }
  }

  // ---------------------------------------------------------------------------
  // [PREMIUM] Storage helpers
  // ---------------------------------------------------------------------------
  Future<SharedPreferences> _prefs() => SharedPreferences.getInstance();

  Future<void> checkAuthStatus() async {
    try {
      if (kIsWeb) {
        // [PREMIUM] Finish a Google redirect sign-in before deciding where to
        // navigate. This is a fast no-op unless a redirect is actually pending.
        await _completePendingGoogleRedirect();

        // A redirect sign-in with "remember me" off keeps the token in memory
        // only, so don't overwrite it with empty storage.
        if (!_isAuthenticated) {
          final prefs = await _prefs();
          _token = prefs.getString(_tokenKey);
          _userName = prefs.getString(_userKey);
          _userEmail = prefs.getString(_emailKey);
        }
      } else {
        _token = await _storage.read(key: _tokenKey);
        _userName = await _storage.read(key: _userKey);
        _userEmail = await _storage.read(key: _emailKey);
      }

      if (_token == null || _token!.isEmpty) {
        _isAuthenticated = false;
        notifyListeners();
        return;
      }

      // [PREMIUM] Restore the local session immediately so the splash screen
      // never waits on the network. Validation happens in the background and
      // only signs the visitor out when the server explicitly rejects the JWT.
      _isAuthenticated = true;
      notifyListeners();
      unawaited(_refreshProfile());
    } catch (_) {
      _token = null;
      _userName = null;
      _userEmail = null;
      _isAuthenticated = false;
      notifyListeners();
    }
  }

  /// [PREMIUM] Background profile refresh. Network failures keep the session
  /// (offline-first); only a 401/403 clears it.
  Future<void> _refreshProfile() async {
    final token = _token;
    if (token == null || token.isEmpty) return;
    try {
      final response = await _dio.get(
        '/auth/me',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      if (_token != token) return; // signed out or switched account meanwhile
      final data = response.data;
      if (data is Map && data['data'] is Map) {
        final user = Map<String, dynamic>.from(data['data'] as Map);
        final name = (user['name'] ?? _userName)?.toString();
        final email = (user['email'] ?? _userEmail)?.toString();
        if (name != _userName || email != _userEmail) {
          _userName = name;
          _userEmail = email;
          await _persistProfileOnly(name ?? '', email ?? '');
          notifyListeners();
        }
      }
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if ((status == 401 || status == 403) && _token == token) {
        await _clearStorage();
        _token = null;
        _isAuthenticated = false;
        notifyListeners();
      }
      // Timeouts/offline/5xx keep the local session.
    } catch (_) {
      // Ignore transient profile-refresh errors.
    }
  }

  Future<void> _persistProfileOnly(String userName, String email) async {
    try {
      if (kIsWeb) {
        final prefs = await _prefs();
        await prefs.setString(_userKey, userName);
        await prefs.setString(_emailKey, email);
      } else {
        await _storage.write(key: _userKey, value: userName);
        await _storage.write(key: _emailKey, value: email);
      }
    } catch (_) {}
  }

  Future<void> _persistAuth(
    String token,
    String userName,
    String email, {
    bool rememberMe = true,
  }) async {
    _token = token;
    _userName = userName;
    _userEmail = email;
    _isAuthenticated = true;

    // [PREMIUM] When the visitor unchecks "Remember me", keep the JWT in memory
    // only. Reopening the app shows the sign-in screen again.
    if (!rememberMe) {
      try {
        await _clearStorage();
      } catch (_) {}
      return;
    }

    try {
      if (kIsWeb) {
        final prefs = await _prefs();
        await prefs.setString(_tokenKey, token);
        await prefs.setString(_userKey, userName);
        await prefs.setString(_emailKey, email);
      } else {
        await _storage.write(key: _tokenKey, value: token);
        await _storage.write(key: _userKey, value: userName);
        await _storage.write(key: _emailKey, value: email);
      }
    } catch (_) {}
  }

  Future<void> _clearStorage() async {
    if (kIsWeb) {
      final prefs = await _prefs();
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
      await prefs.remove(_emailKey);
    } else {
      await _storage.delete(key: _tokenKey);
      await _storage.delete(key: _userKey);
      await _storage.delete(key: _emailKey);
    }
  }

  // ---------------------------------------------------------------------------
  // [PREMIUM] Friendly server/network error extraction
  // ---------------------------------------------------------------------------
  String _serverMessage(Object? data, String fallback) {
    if (data is Map) {
      final message = data['message'] ?? data['error'];
      if (message != null && message.toString().trim().isNotEmpty) {
        return message.toString();
      }
    }
    if (data is String) {
      final text = data.trim();
      if (text.isNotEmpty &&
          !text.startsWith('<') &&
          !text.toLowerCase().contains('<html')) {
        return text.length > 180 ? fallback : text;
      }
    }
    return fallback;
  }

  String _networkMessage(DioException e) {
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return 'The GeoBuzz server is taking longer than usual to respond. Please try again in a moment.';
      case DioExceptionType.connectionError:
        return 'Cannot reach the GeoBuzz server. It may be waking up — wait a few seconds and try again.';
      case DioExceptionType.badCertificate:
        return 'A secure connection could not be established. Please try again.';
      case DioExceptionType.cancel:
        return 'The request was cancelled.';
      case DioExceptionType.badResponse:
        return _serverMessage(e.response?.data, 'Something went wrong. Please try again.');
      default:
        return 'Something went wrong. Please check your connection and try again.';
    }
  }

  void clearError() {
    if (_authError == null) return;
    _authError = null;
    notifyListeners();
  }

  // ---------------------------------------------------------------------------
  // Login
  // ---------------------------------------------------------------------------
  Future<bool> login(
    String email,
    String password, {
    bool rememberMe = true,
  }) async {
    _isLoading = true;
    _authError = null;
    notifyListeners();

    try {
      final response = await _postWithRetry('/auth/login', {
        'email': email.trim().toLowerCase(),
        // [PREMIUM] never trim passwords — spaces can be intentional.
        'password': password,
      });

      final data = response.data;
      if (response.statusCode == 200 &&
          data is Map &&
          data['token'] != null) {
        final token = data['token'].toString();
        final user = data['user'] is Map ? data['user'] as Map : const {};
        final name = (user['name'] ?? email.split('@').first).toString();
        final userEmail = (user['email'] ?? email).toString();

        await _persistAuth(token, name, userEmail, rememberMe: rememberMe);
        _isLoading = false;
        notifyListeners();
        return true;
      }

      _authError = _serverMessage(data, 'Invalid email or password.');
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      debugPrint('Login network error: ${e.type} status=$status');
      if (status == 401 || status == 403) {
        _authError = _serverMessage(
          e.response?.data,
          'Incorrect email or password. Please try again.',
        );
      } else {
        _authError = _networkMessage(e);
      }
    } catch (e) {
      _authError = 'Unexpected sign-in error. Please try again.';
      debugPrint('Login error: $e');
    }

    _isLoading = false;
    notifyListeners();
    return false;
  }

  // ---------------------------------------------------------------------------
  // Register
  // ---------------------------------------------------------------------------
  Future<bool> register(
    String name,
    String email,
    String password, {
    bool rememberMe = true,
  }) async {
    _isLoading = true;
    _authError = null;
    notifyListeners();

    try {
      final response = await _postWithRetry('/auth/register', {
        'name': name.trim(),
        'email': email.trim().toLowerCase(),
        'password': password,
      });

      final data = response.data;
      if ((response.statusCode == 200 || response.statusCode == 201) &&
          data is Map &&
          data['token'] != null) {
        final token = data['token'].toString();
        final user = data['user'] is Map ? data['user'] as Map : const {};
        final userName = (user['name'] ?? name).toString();
        final userEmail = (user['email'] ?? email).toString();

        await _persistAuth(token, userName, userEmail, rememberMe: rememberMe);
        _isLoading = false;
        notifyListeners();
        return true;
      }

      _authError = _serverMessage(data, 'Could not create your account.');
    } on DioException catch (e) {
      _authError = _networkMessage(e);
    } catch (e) {
      _authError = 'Unexpected registration error. Please try again.';
      debugPrint('Register error: $e');
    }

    _isLoading = false;
    notifyListeners();
    return false;
  }

  // ---------------------------------------------------------------------------
  // Google Sign-In
  // ---------------------------------------------------------------------------

  /// [PREMIUM] main() paints the UI before Firebase finishes initialising.
  Future<void> _ensureFirebase() async {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp(
        options: DefaultFirebaseOptions.currentPlatform,
      );
    }
  }

  bool _isPopupUnavailable(String code) {
    final normalized = code.toLowerCase();
    return normalized.contains('popup-blocked') ||
        normalized.contains('operation-not-supported-in-this-environment') ||
        normalized.contains('web-storage-unsupported');
  }

  /// [PREMIUM] Web prefers Firebase's popup flow: modern browsers partition
  /// cross-origin storage, which can make `getRedirectResult()` return null
  /// after a full-page redirect from Google and leave the visitor signed out.
  /// A popup resolves directly in the opener page. Redirect remains as a
  /// fallback when the browser refuses the popup.
  Future<bool> signInWithGoogle({
    bool rememberMe = true,
    String? customEmail,
    String? customName,
  }) async {
    _isLoading = true;
    _authError = null;
    notifyListeners();

    try {
      await _ensureFirebase();

      final googleProvider = fb.GoogleAuthProvider();
      googleProvider.addScope('email');
      googleProvider.addScope('profile');
      googleProvider.setCustomParameters({'prompt': 'select_account'});

      if (kIsWeb) {
        try {
          final credential =
              await fb.FirebaseAuth.instance.signInWithPopup(googleProvider);
          final fbUser = credential.user;
          if (fbUser == null) {
            _authError =
                'Google sign-in did not return an account. Please try again.';
            _isLoading = false;
            notifyListeners();
            return false;
          }
          return await _finishGoogleSignIn(
            fbUser,
            rememberMe: rememberMe,
            customName: customName,
          );
        } on fb.FirebaseAuthException catch (e) {
          if (!_isPopupUnavailable(e.code)) rethrow;
          // Popup refused: fall back to the full-page redirect flow.
          final prefs = await _prefs();
          await prefs.setString(_googleRedirectKey, 'pending');
          await prefs.setString(_googleRememberKey, rememberMe ? '1' : '0');
          await fb.FirebaseAuth.instance.signInWithRedirect(googleProvider);
          // The page is navigating to Google now; keep the loading state so
          // the button cannot be tapped twice while the browser unloads.
          return false;
        }
      }

      final credential =
          await fb.FirebaseAuth.instance.signInWithProvider(googleProvider);
      final fbUser = credential.user;
      if (fbUser == null) {
        _authError = 'Google sign-in did not return an account. Please try again.';
        _isLoading = false;
        notifyListeners();
        return false;
      }

      return await _finishGoogleSignIn(
        fbUser,
        rememberMe: rememberMe,
        customName: customName,
      );
    } catch (e) {
      return _handleGoogleAuthFailure(e);
    }
  }

  /// Completes the redirect when the browser returns from Google.
  Future<void> _completePendingGoogleRedirect() async {
    if (!kIsWeb) return;
    SharedPreferences prefs;
    try {
      prefs = await _prefs();
    } catch (_) {
      return;
    }
    if (prefs.getString(_googleRedirectKey) != 'pending') return;

    final rememberMe = prefs.getString(_googleRememberKey) != '0';
    try {
      await _ensureFirebase();
      final credential = await fb.FirebaseAuth.instance.getRedirectResult();
      final fbUser = credential.user;
      if (fbUser != null) {
        _isLoading = true;
        notifyListeners();
        await _finishGoogleSignIn(fbUser, rememberMe: rememberMe);
      }
    } catch (e) {
      _handleGoogleAuthFailure(e);
    } finally {
      try {
        await prefs.remove(_googleRedirectKey);
        await prefs.remove(_googleRememberKey);
      } catch (_) {}
    }
  }

  Future<bool> _finishGoogleSignIn(
    fb.User fbUser, {
    required bool rememberMe,
    String? customName,
  }) async {
    final email = (fbUser.email ?? '').trim().toLowerCase();
    if (email.isEmpty) {
      _authError = 'This Google account does not expose an email address.';
      _isLoading = false;
      notifyListeners();
      return false;
    }

    try {
      // [PREMIUM] The backend verifies this Firebase ID token. The client can
      // no longer claim an arbitrary email address.
      final idToken = await fbUser.getIdToken();

      final response = await _postWithRetry('/auth/google', {
        'idToken': idToken,
        'email': email,
        'name': fbUser.displayName ?? customName,
        'googleId': fbUser.uid,
      });

      final data = response.data;
      if (response.statusCode == 200 &&
          data is Map &&
          data['token'] != null) {
        final token = data['token'].toString();
        final user = data['user'] is Map ? data['user'] as Map : const {};
        final userName =
            (user['name'] ?? fbUser.displayName ?? email.split('@').first)
                .toString();
        final userEmail = (user['email'] ?? email).toString();

        await _persistAuth(token, userName, userEmail, rememberMe: rememberMe);
        _isLoading = false;
        notifyListeners();
        return true;
      }

      _authError = _serverMessage(data, 'Could not complete Google sign-in.');
    } on DioException catch (e) {
      _authError = _networkMessage(e);
    } catch (e) {
      _authError = 'Could not complete Google sign-in. Please try again.';
      debugPrint('Google backend auth error: $e');
    }

    _isLoading = false;
    notifyListeners();
    return false;
  }

  bool _handleGoogleAuthFailure(Object e) {
    if (e is fb.FirebaseAuthException) {
      final code = e.code.toLowerCase();
      debugPrint('Firebase Google Sign-In error: ${e.code} ${e.message}');
      if (code.contains('popup-closed-by-user') || code.contains('cancelled')) {
        // Deliberate cancellation: no scary error banner.
        _authError = null;
      } else {
        _authError = _googleErrorMessage(code);
      }
    } else {
      debugPrint('Google Sign-In unavailable: $e');
      _authError = kIsWeb
          ? 'Google Sign-In is unavailable right now. Please use email and password.'
          : 'Google Sign-In is not available in this build. Please use email and password.';
    }
    _isLoading = false;
    notifyListeners();
    return false;
  }

  String _googleErrorMessage(String code) {
    if (code.contains('popup-blocked')) {
      return 'Your browser blocked the Google popup. Allow popups for this site and try again.';
    }
    if (code.contains('web-storage-unsupported')) {
      return 'Your browser is blocking the storage Google sign-in needs. Allow site data/cookies for this site and try again.';
    }
    if (code.contains('unauthorized-domain') || code.contains('invalid-origin')) {
      return 'Google sign-in is not enabled for this domain yet. Use email and password, or add this domain in Firebase Authentication → Settings.';
    }
    if (code.contains('operation-not-allowed')) {
      return 'Google sign-in is not enabled for this app yet. Please use email and password.';
    }
    if (code.contains('network-request-failed')) {
      return 'Cannot reach Google. Check your internet connection and try again.';
    }
    if (code.contains('account-exists-with-different-credential')) {
      return 'An account already exists with this email. Sign in with your password instead.';
    }
    return 'Google sign-in failed. Please try again or use email and password.';
  }

  Future<void> logout() async {
    try {
      await _clearStorage();
    } catch (_) {}
    // Also close any lingering Firebase Google session.
    try {
      if (fb.FirebaseAuth.instance.currentUser != null) {
        await fb.FirebaseAuth.instance.signOut();
      }
    } catch (_) {}
    _token = null;
    _userName = null;
    _userEmail = null;
    _isAuthenticated = false;
    _authError = null;
    notifyListeners();
  }
}
