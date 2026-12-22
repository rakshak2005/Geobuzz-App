import 'package:flutter/foundation.dart';

// ============================================================================
// GEOBUZZ PREMIUM REDESIGN — [PREMIUM] auth connectivity hardening
// Changes are marked with "[PREMIUM]" so every redesign touchpoint is easy to
// find. This file now resolves the correct API host for every platform,
// including Flutter Web builds served from Vercel/Render instead of localhost.
// ============================================================================
class ApiConfig {
  static const String _customBaseUrl = String.fromEnvironment('API_URL');

  // Production API used by store/web release builds.
  static const String _productionBaseUrl =
      'https://geobuzz-backend.onrender.com/api';

  static String get baseUrl {
    if (_customBaseUrl.isNotEmpty) {
      return _customBaseUrl.endsWith('/api')
          ? _customBaseUrl
          : '$_customBaseUrl/api';
    }

    // [PREMIUM] On Web, `kReleaseMode` is not enough: a debug build can also be
    // deployed. Detect the browser host so a deployed web build never points at
    // the visitor's own localhost (a very common "login does nothing" bug).
    if (kIsWeb) {
      final host = Uri.base.host.toLowerCase();
      final isLocalHost = host.isEmpty ||
          host == 'localhost' ||
          host == '127.0.0.1' ||
          host == '0.0.0.0' ||
          host.endsWith('.local');
      if (isLocalHost) return 'http://localhost:5000/api';

      // [PREMIUM] Deployed web builds talk to the API through the same origin
      // (Vercel rewrites /api/* to the Render backend). Same-origin requests
      // skip the browser CORS preflight entirely and are not blocked when
      // Cloudflare challenges direct onrender.com requests from a network.
      final origin = Uri.base.hasScheme && Uri.base.origin != 'null'
          ? Uri.base.origin
          : _productionBaseUrl.replaceFirst('/api', '');
      return '$origin/api';
    }

    if (kReleaseMode) {
      return _productionBaseUrl;
    }

    // Android emulator reaches the host machine through 10.0.2.2.
    return 'http://10.0.2.2:5000/api';
  }
}
