import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'firebase_options.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/domain/auth_provider.dart';
import 'features/rules/domain/rule_provider.dart';
import 'features/history/domain/history_provider.dart';
import 'features/home/presentation/responsive_scaffold.dart';
import 'features/onboarding/presentation/hero_onboarding_screen.dart';
import 'shared/widgets/geobuzz_preloader.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // [PREMIUM] Start the UI immediately and initialise Firebase in the
  // background. Awaiting Firebase here delayed first paint by hundreds of
  // milliseconds on every launch, even when Google sign-in was never used.
  runApp(const GeoBuzzApp());
  unawaited(_initFirebase());
}

Future<void> _initFirebase() async {
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (e) {
    debugPrint('Firebase init notice: $e');
  }
}

class GeoBuzzApp extends StatelessWidget {
  const GeoBuzzApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => RuleProvider()),
        ChangeNotifierProvider(create: (_) => HistoryProvider()),
      ],
      child: MaterialApp(
        title: 'GeoBuzz - Automate by Location',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        darkTheme: AppTheme.lightTheme,
        themeMode: ThemeMode.light, // Default to clean present light theme
        // [PREMIUM] Restore the saved session before onboarding. Previously the
        // app jumped straight to the hero screen, so a "remember me" session
        // looked expired until the visitor signed in again.
        home: const SplashScreen(),
      ),
    );
  }
}

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  @override
  void initState() {
    super.initState();
    _checkInitialNavigation();
  }

  Future<void> _checkInitialNavigation() async {
    // [PREMIUM] No artificial one-second wait. We only hold the splash for a
    // minimum of ~300 ms so the brand does not flash, and the session read is
    // local (the backend refresh happens in the background).
    final started = DateTime.now();
    final authProvider = context.read<AuthProvider>();
    await authProvider.checkAuthStatus();

    final elapsed = DateTime.now().difference(started);
    if (elapsed < const Duration(milliseconds: 300)) {
      await Future.delayed(const Duration(milliseconds: 300) - elapsed);
    }

    if (!mounted) return;

    if (authProvider.isAuthenticated) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => const ResponsiveScaffold(),
        ),
      );
    } else {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => const HeroOnboardingScreen(),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // [PREMIUM] Warm paper splash so launch matches the redesigned interior.
      backgroundColor: const Color(0xFFF4F1E8),
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 28.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const GeoBuzzPreloader(
                  size: 110,
                ),
                const SizedBox(height: 28),
                RichText(
                  text: const TextSpan(
                    children: [
                      TextSpan(
                        text: 'Geo',
                        style: TextStyle(
                          fontSize: 34,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF131A16),
                          letterSpacing: -0.5,
                        ),
                      ),
                      TextSpan(
                        text: 'Buzz',
                        style: TextStyle(
                          fontSize: 34,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF14563F),
                          letterSpacing: -0.5,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'AUTOMATE BY LOCATION',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 2.0,
                    color: Color(0xFF64748B),
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Your phone knows where you are.\nGeoBuzz knows what to do.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: Color(0xFF64748B),
                    fontWeight: FontWeight.w500,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
