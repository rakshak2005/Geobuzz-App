import 'package:flutter/material.dart';

// ============================================================================
// GEOBUZZ PREMIUM REDESIGN — [PREMIUM] shared design language
//
// A warm, editorial system inspired by premium print + product websites:
//   • paper / ink / forest palette (no neon gradients or glass blur)
//   • Playfair Display for headlines, system sans for UI
//   • hairline borders, generous whitespace, quiet shadows
//
// Every redesigned screen imports this file so the product feels consistent.
// Search for "[PREMIUM]" to find the redesign touchpoints.
// ============================================================================
class PremiumColors {
  static const Color paper = Color(0xFFF4F1E8);
  static const Color paperDeep = Color(0xFFEBE6D9);
  static const Color card = Color(0xFFFCFAF4);
  static const Color cardAlt = Color(0xFFF8F5EC);
  static const Color ink = Color(0xFF131A16);
  static const Color inkSoft = Color(0xFF314039);
  static const Color muted = Color(0xFF6F7A73);
  static const Color faint = Color(0xFF98A29B);
  static const Color line = Color(0xFFDED8C9);
  static const Color lineStrong = Color(0xFFC7BFAE);
  static const Color forest = Color(0xFF14563F);
  static const Color forestDeep = Color(0xFF0E3D2D);
  static const Color forestSoft = Color(0xFFE2EBE4);
  static const Color terracotta = Color(0xFFAD5F39);
  static const Color terracottaSoft = Color(0xFFF2E2D7);
  static const Color ochre = Color(0xFFB98A2E);
  static const Color ochreSoft = Color(0xFFF6EBD3);
  static const Color slate = Color(0xFF47586A);
  static const Color slateSoft = Color(0xFFE4E9ED);
  static const Color danger = Color(0xFFA94334);
  static const Color dangerSoft = Color(0xFFF6E2DE);
  static const Color darkPanel = Color(0xFF111B16);
  static const Color darkPanelAlt = Color(0xFF17251E);
  static const Color cream = Color(0xFFF7F3E7);
  static const Color creamMuted = Color(0xFFB9C2B8);
}

class PremiumType {
  static TextStyle display(
    double size, {
    FontWeight weight = FontWeight.w600,
    Color color = PremiumColors.ink,
    double height = 1.08,
    double letterSpacing = -0.6,
  }) {
    return TextStyle(
      fontFamily: 'PlayfairDisplay',
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
    );
  }

  static TextStyle body(
    double size, {
    FontWeight weight = FontWeight.w400,
    Color color = PremiumColors.inkSoft,
    double height = 1.45,
    double letterSpacing = 0,
  }) {
    return TextStyle(
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
    );
  }

  static TextStyle eyebrow({
    Color color = PremiumColors.muted,
    double size = 10.5,
    double letterSpacing = 1.7,
  }) {
    return TextStyle(
      fontSize: size,
      fontWeight: FontWeight.w700,
      color: color,
      letterSpacing: letterSpacing,
    );
  }
}

/// A quiet surface used across the redesigned app.
class PremiumPanel extends StatelessWidget {
  const PremiumPanel({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(22),
    this.margin,
    this.radius = 18,
    this.color,
    this.borderColor,
    this.dark = false,
    this.shadow = true,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry? margin;
  final double radius;
  final Color? color;
  final Color? borderColor;
  final bool dark;
  final bool shadow;

  @override
  Widget build(BuildContext context) {
    // [PREMIUM] RepaintBoundary keeps each panel's shadow/border on its own
    // layer, so scrolling and live map updates no longer repaint the whole page.
    return RepaintBoundary(
      child: Container(
        margin: margin,
        padding: padding,
        decoration: BoxDecoration(
          color: color ?? (dark ? PremiumColors.darkPanel : PremiumColors.card),
          borderRadius: BorderRadius.circular(radius),
          border: Border.all(
            color: borderColor ??
                (dark
                    ? Colors.white.withValues(alpha: 0.09)
                    : PremiumColors.line),
          ),
          boxShadow: shadow
              ? [
                  BoxShadow(
                    color:
                        PremiumColors.ink.withValues(alpha: dark ? 0.16 : 0.03),
                    blurRadius: 14,
                    offset: const Offset(0, 6),
                  ),
                ]
              : null,
        ),
        child: child,
      ),
    );
  }
}

/// Small uppercase section label with an optional trailing rule.
class PremiumSectionLabel extends StatelessWidget {
  const PremiumSectionLabel(
    this.label, {
    super.key,
    this.trailing,
    this.color = PremiumColors.muted,
  });

  final String label;
  final Widget? trailing;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Text(label.toUpperCase(), style: PremiumType.eyebrow(color: color)),
        const SizedBox(width: 12),
        Expanded(
          child: Container(
            height: 1,
            color: PremiumColors.line,
          ),
        ),
        if (trailing != null) ...[
          const SizedBox(width: 12),
          trailing!,
        ],
      ],
    );
  }
}

/// Primary action: solid ink (or forest) pill with a quiet hover lift.
class PremiumButton extends StatelessWidget {
  const PremiumButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.dark = true,
    this.compact = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool dark;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      onPressed: onPressed,
      style: ElevatedButton.styleFrom(
        elevation: 0,
        backgroundColor: dark ? PremiumColors.ink : PremiumColors.forest,
        foregroundColor: dark ? PremiumColors.cream : Colors.white,
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 14 : 18,
          vertical: compact ? 10 : 13,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
        ),
        textStyle: TextStyle(
          fontSize: compact ? 12.5 : 13.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.1,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: compact ? 16 : 18),
            const SizedBox(width: 7),
          ],
          Text(label),
        ],
      ),
    );
  }
}
