import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

// ============================================================================
// GEOBUZZ PREMIUM REDESIGN — [PREMIUM] smooth authentication flow
// Fixes: remember-me is now honoured, passwords are never trimmed, duplicate
// submissions are ignored, Google errors are shown inline, and the previous
// fake "password reset sent" toast was replaced by an honest recovery dialog.
// Search for "[PREMIUM]" to find every change.
// ============================================================================
import '../../../shared/widgets/hero_video_background.dart';
import '../domain/auth_provider.dart';
import '../../home/presentation/responsive_scaffold.dart';
import 'auth_widgets.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  bool _isLogin = true;
  bool _keepMeSignedIn = true;
  String? _inlineError;
  final _formKey = GlobalKey<FormState>();

  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _confirmPasswordController =
      TextEditingController();

  bool _obscurePassword = true;
  bool _obscureConfirmPassword = true;

  @override
  void initState() {
    super.initState();
    // [PREMIUM] Surface any error left by a failed Google redirect sign-in.
    _inlineError = context.read<AuthProvider>().authError;
    // [PREMIUM] Wake the hosted API in the background while the visitor types
    // so the first sign-in attempt does not hit a sleeping server.
    context.read<AuthProvider>().warmUpServer();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  void _selectMode(bool isLogin) {
    if (_isLogin == isLogin) return;
    context.read<AuthProvider>().clearError();
    setState(() {
      _isLogin = isLogin;
      _inlineError = null;
    });
  }

  Future<void> _submit() async {
    // [PREMIUM] Guard against double taps while a request is in flight.
    final current = context.read<AuthProvider>();
    if (current.isLoading) return;

    // Clear any stale server error as soon as the visitor retries.
    current.clearError();
    setState(() => _inlineError = null);

    if (!_formKey.currentState!.validate()) return;

    final authProvider = context.read<AuthProvider>();
    bool success = false;

    if (_isLogin) {
      success = await authProvider.login(
        _emailController.text.trim(),
        // [PREMIUM] Do not trim passwords: spaces may be part of the password.
        _passwordController.text,
        rememberMe: _keepMeSignedIn,
      );
    } else {
      if (_passwordController.text != _confirmPasswordController.text) {
        setState(() => _inlineError = 'Passwords do not match.');
        return;
      }

      success = await authProvider.register(
        _nameController.text.trim(),
        _emailController.text.trim(),
        _passwordController.text,
        rememberMe: _keepMeSignedIn,
      );
    }

    if (!mounted) return;
    setState(() {
      _inlineError = success ? null : authProvider.authError;
    });
    if (success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
              _isLogin ? 'Welcome back!' : 'Account registered successfully!'),
          backgroundColor: const Color(0xFF10B981),
          duration: const Duration(seconds: 2),
        ),
      );
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const ResponsiveScaffold()),
      );
    }
  }

  Future<void> _signInWithGoogle() async {
    final authProvider = context.read<AuthProvider>();
    if (authProvider.isLoading) return;

    authProvider.clearError();
    setState(() => _inlineError = null);

    final success = await authProvider.signInWithGoogle(
      rememberMe: _keepMeSignedIn,
    );

    if (!mounted) return;
    setState(() {
      _inlineError = success ? null : authProvider.authError;
    });

    if (success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Welcome, ${authProvider.userName ?? "User"}!'),
          backgroundColor: const Color(0xFF10B981),
          duration: const Duration(seconds: 2),
        ),
      );
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const ResponsiveScaffold()),
      );
    }
  }

  // [PREMIUM] Clear stale server errors as soon as the visitor edits a field.
  void _handleFieldChanged(String _) {
    if (_inlineError != null) setState(() => _inlineError = null);
    context.read<AuthProvider>().clearError();
  }

  // [PREMIUM] The old implementation showed a fake "reset link sent" message
  // even though no email was ever sent. This dialog is honest about the
  // current recovery options and gives the visitor a next step.
  void _forgotPassword() {
    final emailController = TextEditingController(
      text: _emailController.text.trim(),
    );

    showDialog<void>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
          ),
          title: const Row(
            children: [
              Icon(Icons.lock_reset_rounded, color: kAuthCyan, size: 22),
              SizedBox(width: 9),
              Text(
                'Password recovery',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 17),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'If you created your account with Google, use "Continue with Google" to sign back in.',
                style: TextStyle(fontSize: 13.5, height: 1.45),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: emailController,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Account email',
                  prefixIcon: Icon(Icons.mail_outline_rounded),
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'For email accounts, contact support and we will verify your identity before resetting the password.',
                style: TextStyle(fontSize: 12.5, height: 1.45),
              ),
              const SizedBox(height: 8),
              const SelectableText(
                'support@geobuzz.app',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF007A7C),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: const Text('Close'),
            ),
            FilledButton(
              onPressed: () {
                final email = emailController.text.trim();
                Navigator.of(dialogContext).pop();
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      email.isEmpty
                          ? 'Email support@geobuzz.app to recover your account.'
                          : 'Email support@geobuzz.app from $email to recover your account.',
                    ),
                    backgroundColor: const Color(0xFF0F172A),
                  ),
                );
              },
              child: const Text('Got it'),
            ),
          ],
        );
      },
    ).whenComplete(emailController.dispose);
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = context.watch<AuthProvider>();
    final size = MediaQuery.of(context).size;
    final isDesktop = size.width >= 800;
    final isSmall = size.width <= 380;
    final isShort = size.height < 560;
    final condensedPrivacy = size.width < 480;
    final reducedMotion = MediaQuery.of(context).disableAnimations;
    final hPad = isDesktop ? 32.0 : (isSmall ? 16.0 : 20.0);

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        children: [
          // Kept: purple Earth / starfield background.
          RepaintBoundary(
            child: HeroVideoBackground(reducedMotion: reducedMotion),
          ),
          // Subtle readability scrim only — the globe stays clearly visible.
          Positioned.fill(
            child: Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Color(0x99000000),
                    Color(0x8C000000),
                    Color(0x99000000),
                  ],
                ),
              ),
            ),
          ),
          SafeArea(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Pinned top bar.
                Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 10),
                  child: EntranceFade(
                    slide: 8,
                    child: GeoBuzzTopBar(condensed: condensedPrivacy),
                  ),
                ),
                // Center content: scrolls when tight, centers when roomy.
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, viewport) {
                      return SingleChildScrollView(
                        padding: EdgeInsets.symmetric(
                          horizontal: hPad,
                          vertical: isShort ? 6 : 10,
                        ),
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: viewport.maxHeight <= 20
                                ? 0.0
                                : viewport.maxHeight - 20,
                          ),
                          child: Center(
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(
                                maxWidth: 490,
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  AuthHeader(
                                    isLogin: _isLogin,
                                    compact: isShort,
                                  ),
                                  const SizedBox(height: 10),
                                  EntranceFade(
                                    delay: const Duration(milliseconds: 380),
                                    slide: 18,
                                    child: _AuthCard(
                                      isLogin: _isLogin,
                                      isSmall: isSmall,
                                      isLoading: authProvider.isLoading,
                                      inlineError: _inlineError,
                                      keepMeSignedIn: _keepMeSignedIn,
                                      obscurePassword: _obscurePassword,
                                      obscureConfirmPassword:
                                          _obscureConfirmPassword,
                                      nameController: _nameController,
                                      emailController: _emailController,
                                      passwordController: _passwordController,
                                      confirmPasswordController:
                                          _confirmPasswordController,
                                      formKey: _formKey,
                                      onSelectMode: _selectMode,
                                      onTogglePassword: () => setState(
                                        () => _obscurePassword =
                                            !_obscurePassword,
                                      ),
                                      onToggleConfirmPassword: () => setState(
                                        () => _obscureConfirmPassword =
                                            !_obscureConfirmPassword,
                                      ),
                                      onToggleRemember: (value) => setState(
                                        () => _keepMeSignedIn = value ?? true,
                                      ),
                                      onFieldChanged: _handleFieldChanged,
                                      onForgotPassword: _forgotPassword,
                                      onSubmit: _submit,
                                      onGoogleSignIn: _signInWithGoogle,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
                // Pinned trust footer.
                Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 14),
                  child: const EntranceFade(
                    delay: Duration(milliseconds: 500),
                    slide: 8,
                    child: AuthTrustFooter(),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Compact white authentication surface. Pure UI — every side effect
/// (submit, validation, navigation) lives in the parent screen.
class _AuthCard extends StatelessWidget {
  const _AuthCard({
    required this.isLogin,
    required this.isSmall,
    required this.isLoading,
    required this.inlineError,
    required this.keepMeSignedIn,
    required this.obscurePassword,
    required this.obscureConfirmPassword,
    required this.nameController,
    required this.emailController,
    required this.passwordController,
    required this.confirmPasswordController,
    required this.formKey,
    required this.onSelectMode,
    required this.onTogglePassword,
    required this.onToggleConfirmPassword,
    required this.onToggleRemember,
    required this.onFieldChanged,
    required this.onForgotPassword,
    required this.onSubmit,
    required this.onGoogleSignIn,
  });

  final bool isLogin;
  final bool isSmall;
  final bool isLoading;
  final String? inlineError;
  final bool keepMeSignedIn;
  final bool obscurePassword;
  final bool obscureConfirmPassword;
  final TextEditingController nameController;
  final TextEditingController emailController;
  final TextEditingController passwordController;
  final TextEditingController confirmPasswordController;
  final GlobalKey<FormState> formKey;
  final ValueChanged<bool> onSelectMode;
  final VoidCallback onTogglePassword;
  final VoidCallback onToggleConfirmPassword;
  final ValueChanged<bool?> onToggleRemember;
  final ValueChanged<String> onFieldChanged;
  final VoidCallback onForgotPassword;
  final VoidCallback onSubmit;
  final VoidCallback onGoogleSignIn;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(isSmall ? 20 : 22);
    // [PREMIUM] This card used a full-size BackdropFilter blur(18). Every
    // keystroke rebuilt the card and forced the GPU to re-blur the looping
    // video behind it — the main source of typing lag on the sign-in screen.
    // A quiet translucent surface reads the same over the poster and costs
    // nothing to repaint.
    return Container(
      decoration: BoxDecoration(
        borderRadius: radius,
        color: const Color(0xF0182430),
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.14),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.35),
            blurRadius: 28,
            offset: const Offset(0, 16),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: radius,
        child: Container(
          padding: EdgeInsets.symmetric(
            horizontal: isSmall ? 18 : 24,
            vertical: isSmall ? 16 : 20,
          ),
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Color(0x141A2530),
                Color(0x08111A23),
              ],
            ),
          ),
          child: Form(
            key: formKey,
            child: AutofillGroup(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  AuthModeToggle(
                    isLogin: isLogin,
                    onSelect: onSelectMode,
                  ),
                  const SizedBox(height: 12),
                  if (!isLogin) ...[
                    AuthInput(
                      label: 'Full name',
                      controller: nameController,
                      hintText: 'Jane Doe',
                      prefixIcon: Icons.person_outline_rounded,
                      keyboardType: TextInputType.name,
                      autofillHints: const [AutofillHints.name],
                      onChanged: onFieldChanged,
                      validator: (val) => val == null || val.trim().isEmpty
                          ? 'Please enter your name'
                          : null,
                    ),
                    const SizedBox(height: 10),
                  ],
                  AuthInput(
                    label: 'Email address',
                    controller: emailController,
                    hintText: 'you@example.com',
                    prefixIcon: Icons.mail_outline_rounded,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [AutofillHints.email],
                    onChanged: onFieldChanged,
                    validator: (val) {
                      if (val == null || val.trim().isEmpty) {
                        return 'Please enter email';
                      }
                      if (!val.contains('@') || !val.contains('.')) {
                        return 'Please enter a valid email address';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      const Text(
                        'Password',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w500,
                          color: Color(0xE6FFFFFF),
                        ),
                      ),
                      if (isLogin)
                        TextButton(
                          onPressed: onForgotPassword,
                          style: TextButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            foregroundColor: kAuthCyan,
                            textStyle: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          child: const Text('Forgot password?'),
                        ),
                    ],
                  ),
                  const SizedBox(height: 5),
                  AuthInput(
                    controller: passwordController,
                    hintText: 'Enter your password',
                    prefixIcon: Icons.lock_outline_rounded,
                    obscureText: obscurePassword,
                    textInputAction: TextInputAction.done,
                    onFieldSubmitted: (_) => onSubmit(),
                    autofillHints: isLogin
                        ? const [AutofillHints.password]
                        : const [AutofillHints.newPassword],
                    onChanged: onFieldChanged,
                    suffixIcon: _VisibilityToggle(
                      obscured: obscurePassword,
                      onPressed: onTogglePassword,
                    ),
                    validator: (val) {
                      if (val == null || val.isEmpty) {
                        return 'Please enter password';
                      }
                      if (val.length < 6) {
                        return 'Password must be at least 6 characters';
                      }
                      return null;
                    },
                  ),
                  if (!isLogin) ...[
                    const SizedBox(height: 10),
                    AuthInput(
                      label: 'Confirm password',
                      controller: confirmPasswordController,
                      hintText: 'Re-enter your password',
                      prefixIcon: Icons.lock_outline_rounded,
                      obscureText: obscureConfirmPassword,
                      autofillHints: const [AutofillHints.newPassword],
                      onChanged: onFieldChanged,
                      suffixIcon: _VisibilityToggle(
                        obscured: obscureConfirmPassword,
                        onPressed: onToggleConfirmPassword,
                      ),
                      validator: (val) {
                        if (val == null || val.isEmpty) {
                          return 'Please confirm your password';
                        }
                        if (val != passwordController.text) {
                          return 'Passwords do not match';
                        }
                        return null;
                      },
                    ),
                  ],
                  const SizedBox(height: 7),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      SizedBox(
                        height: 18,
                        width: 18,
                        child: Checkbox(
                          value: keepMeSignedIn,
                          activeColor: kAuthCyan,
                          checkColor: kAuthCyanInk,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(4),
                          ),
                          side: const BorderSide(
                            color: Color(0x66FFFFFF),
                            width: 1.4,
                          ),
                          onChanged: onToggleRemember,
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text(
                        'Keep me signed in',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: Color(0xB3FFFFFF),
                        ),
                      ),
                    ],
                  ),
                  AuthInlineError(message: inlineError),
                  const SizedBox(height: 12),
                  PrimaryAuthButton(
                    label: isLogin ? 'Sign in' : 'Create account',
                    isLoading: isLoading,
                    onPressed: onSubmit,
                  ),
                  const SizedBox(height: 10),
                  const AuthDivider(),
                  const SizedBox(height: 10),
                  GoogleSignInButton(
                    isLoading: isLoading,
                    onPressed: onGoogleSignIn,
                  ),
                  const SizedBox(height: 10),
                  RichText(
                    textAlign: TextAlign.center,
                    text: const TextSpan(
                      style: TextStyle(
                        fontSize: 10.5,
                        color: Color(0x73FFFFFF),
                        height: 1.4,
                      ),
                      children: [
                        TextSpan(
                          text: 'By continuing, you agree to GeoBuzz ',
                        ),
                        TextSpan(
                          text: 'Terms',
                          style: TextStyle(
                            color: Color(0xBFFFFFFF),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        TextSpan(text: ' and acknowledge the '),
                        TextSpan(
                          text: 'Privacy Notice',
                          style: TextStyle(
                            color: Color(0xBFFFFFFF),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        TextSpan(text: '.'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _VisibilityToggle extends StatelessWidget {
  const _VisibilityToggle({
    required this.obscured,
    required this.onPressed,
  });

  final bool obscured;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      padding: EdgeInsets.zero,
      constraints: const BoxConstraints(),
      icon: Icon(
        obscured ? Icons.visibility_off_outlined : Icons.visibility_outlined,
        color: const Color(0x73FFFFFF),
        size: 18,
      ),
      onPressed: onPressed,
      tooltip: obscured ? 'Show password' : 'Hide password',
    );
  }
}
