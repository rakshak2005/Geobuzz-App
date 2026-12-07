import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';

import '../../../core/services/location_service.dart';
import '../../../core/services/rule_engine.dart';
import '../../../core/theme/premium_theme.dart';
import '../../../shared/models/rule_model.dart';
import '../../../shared/models/rule_trigger.dart';
import '../../../shared/models/rule_action.dart';
import '../../../shared/models/history_item.dart';
import '../../../shared/widgets/alarm_banner.dart';
import '../../../shared/widgets/command_palette_modal.dart';
import '../../rules/domain/rule_provider.dart';
import '../../rules/presentation/rule_wizard_screen.dart';
import '../../history/domain/history_provider.dart';
import '../../auth/domain/auth_provider.dart';
import '../../auth/presentation/auth_screen.dart';

// ============================================================================
// GEOBUZZ PREMIUM REDESIGN — [PREMIUM] authenticated workspace
//
// This file replaces the previous neon/glassmorphism dashboard with a quieter,
// editorial workspace: warm paper, ink typography, Playfair Display headlines,
// hairline panels and a single forest-green accent.
//
// All original features are preserved:
//   • live GPS engine toggle + on-device geofence evaluation
//   • overview KPIs, live map, next-up list, saved places, activity feed
//   • automations search/filter, enable/pause, test, edit, delete
//   • full map view, activity history + filters + clear
//   • settings, privacy, permissions, sign out
//   • command palette (Ctrl/⌘ K) and create-automation wizard
//
// Search for "[PREMIUM]" to find every redesign touchpoint.
// ============================================================================
class ResponsiveScaffold extends StatefulWidget {
  const ResponsiveScaffold({super.key});

  @override
  State<ResponsiveScaffold> createState() => _ResponsiveScaffoldState();
}

class _ResponsiveScaffoldState extends State<ResponsiveScaffold> {
  int _selectedIndex = 0;
  final TextEditingController _searchController = TextEditingController();
  String _automationFilter = 'All';
  String _automationQuery = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<RuleProvider>().loadRules();
      context.read<HistoryProvider>().loadHistory();
      RuleEngine.instance.initialize();
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _openCreateWizard([RuleModel? existingRule]) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => RuleWizardScreen(existingRule: existingRule),
      ),
    );
  }

  void _openCommandPalette() {
    showDialog(
      context: context,
      barrierColor: PremiumColors.ink.withValues(alpha: 0.42),
      builder: (_) => CommandPaletteModal(
        onNavigate: (idx) => setState(() => _selectedIndex = idx),
        onOpenCreateWizard: _openCreateWizard,
      ),
    );
  }

  Future<void> _logout() async {
    await context.read<AuthProvider>().logout();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const AuthScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.keyK, control: true):
            _openCommandPalette,
        const SingleActivator(LogicalKeyboardKey.keyK, meta: true):
            _openCommandPalette,
      },
      child: Focus(
        autofocus: true,
        child: LayoutBuilder(
          builder: (context, constraints) {
            final isDesktop = constraints.maxWidth >= 1040;
            return isDesktop ? _buildDesktopLayout() : _buildMobileLayout();
          },
        ),
      ),
    );
  }

  // ==========================================================================
  // DESKTOP SHELL
  // ==========================================================================
  Widget _buildDesktopLayout() {
    return Scaffold(
      backgroundColor: PremiumColors.paper,
      body: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _buildSidebar(),
          Expanded(
            child: Column(
              children: [
                _buildTopBar(),
                const AlarmBanner(),
                Expanded(child: _buildBody(isDesktop: true)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSidebar() {
    // [PREMIUM] No context.watch here. The shell is built once; the engine card
    // and the account footer subscribe on their own, so toggling a rule or
    // updating the profile no longer rebuilds the whole workspace.
    return Container(
      width: 258,
      color: PremiumColors.darkPanel,
      child: SafeArea(
        right: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 26, 24, 28),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: Image.asset(
                      'assets/images/logo.png',
                      width: 38,
                      height: 38,
                      // [PREMIUM] Decode the logo at display size instead of the
                      // full source resolution — cheaper first paint and memory.
                      cacheWidth: 120,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: PremiumColors.forest,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(
                          Icons.location_on_rounded,
                          color: PremiumColors.cream,
                          size: 21,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 11),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      RichText(
                        text: const TextSpan(
                          children: [
                            TextSpan(
                              text: 'Geo',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: PremiumColors.cream,
                                letterSpacing: -0.5,
                              ),
                            ),
                            TextSpan(
                              text: 'Buzz',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF8FC7A8),
                                letterSpacing: -0.5,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        'AUTOMATE BY LOCATION',
                        style: PremiumType.eyebrow(
                          color: PremiumColors.creamMuted,
                          size: 7.5,
                          letterSpacing: 1.35,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
              child: Text(
                'WORKSPACE',
                style: PremiumType.eyebrow(
                  color: PremiumColors.creamMuted.withValues(alpha: 0.72),
                  size: 9.5,
                  letterSpacing: 1.6,
                ),
              ),
            ),
            const SizedBox(height: 4),
            _sidebarNav(0, 'Home', Icons.home_outlined),
            _sidebarNav(1, 'Automations', Icons.bolt_outlined),
            _sidebarNav(2, 'Map', Icons.map_outlined),
            _sidebarNav(3, 'Activity', Icons.insights_outlined),
            const SizedBox(height: 26),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
              child: Text(
                'SYSTEM',
                style: PremiumType.eyebrow(
                  color: PremiumColors.creamMuted.withValues(alpha: 0.72),
                  size: 9.5,
                  letterSpacing: 1.6,
                ),
              ),
            ),
            const SizedBox(height: 4),
            _sidebarNav(4, 'Settings', Icons.tune_rounded),
            const Spacer(),
            _sidebarEngineCard(),
            const SizedBox(height: 14),
            Consumer<AuthProvider>(
              builder: (context, authProvider, _) {
                final name = authProvider.userName?.trim().isNotEmpty == true
                    ? authProvider.userName!.trim()
                    : 'GeoBuzz member';
                return Padding(
                  padding: const EdgeInsets.fromLTRB(18, 0, 18, 20),
                  child: Row(
                    children: [
                      _initialsAvatar(name, size: 38, dark: true),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: PremiumColors.cream,
                              ),
                            ),
                            const SizedBox(height: 1),
                            Text(
                              authProvider.userEmail ?? 'On-device geofencing',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10.5,
                                color: PremiumColors.creamMuted
                                    .withValues(alpha: 0.8),
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Sign out',
                        onPressed: _logout,
                        icon: const Icon(
                          Icons.logout_rounded,
                          size: 18,
                          color: PremiumColors.creamMuted,
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _sidebarNav(int index, String title, IconData icon) {
    final selected = _selectedIndex == index;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
      child: Material(
        color: selected
            ? PremiumColors.cream.withValues(alpha: 0.10)
            : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: () => setState(() => _selectedIndex = index),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
            child: Row(
              children: [
                Icon(
                  icon,
                  size: 18,
                  color: selected
                      ? PremiumColors.cream
                      : PremiumColors.creamMuted.withValues(alpha: 0.72),
                ),
                const SizedBox(width: 12),
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: selected
                        ? PremiumColors.cream
                        : PremiumColors.creamMuted,
                  ),
                ),
                if (selected) ...[
                  const Spacer(),
                  Container(
                    width: 5,
                    height: 5,
                    decoration: const BoxDecoration(
                      color: Color(0xFF8FC7A8),
                      shape: BoxShape.circle,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _sidebarEngineCard() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Consumer<RuleProvider>(
        builder: (context, ruleProvider, _) {
          final activeCount = ruleProvider.activeCount;
          return ValueListenableBuilder<bool>(
            valueListenable: LocationService.instance.isTracking,
            builder: (context, isTracking, _) {
              return Container(
                padding: const EdgeInsets.fromLTRB(14, 13, 12, 13),
                decoration: BoxDecoration(
                  color: PremiumColors.darkPanelAlt,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.07),
                  ),
                ),
                child: Row(
                  children: [
                    _pulseDot(
                      isTracking
                          ? const Color(0xFF8FC7A8)
                          : PremiumColors.creamMuted,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            isTracking ? 'Engine live' : 'Engine paused',
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: PremiumColors.cream,
                            ),
                          ),
                          const SizedBox(height: 1),
                          Text(
                            '$activeCount automations · on-device',
                            style: TextStyle(
                              fontSize: 9.5,
                              color: PremiumColors.creamMuted
                                  .withValues(alpha: 0.8),
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(
                      height: 26,
                      width: 42,
                      child: FittedBox(
                        fit: BoxFit.contain,
                        child: Switch(
                          value: isTracking,
                          activeTrackColor: const Color(0xFF8FC7A8),
                          activeThumbColor: PremiumColors.darkPanel,
                          inactiveThumbColor: PremiumColors.creamMuted,
                          inactiveTrackColor:
                              Colors.white.withValues(alpha: 0.12),
                          trackOutlineColor:
                              WidgetStateProperty.all(Colors.transparent),
                          onChanged: _setTracking,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }

  void _setTracking(bool enabled) {
    if (enabled) {
      RuleEngine.instance.initialize();
    } else {
      LocationService.instance.stopPositionStream();
    }
  }

  Widget _buildTopBar() {
    final pageLabel = switch (_selectedIndex) {
      0 => 'Overview',
      1 => 'Automations',
      2 => 'Map',
      3 => 'Activity',
      _ => 'Settings',
    };
    final today = DateFormat('EEE, d MMM').format(DateTime.now());

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 30, vertical: 16),
      decoration: const BoxDecoration(
        color: PremiumColors.paper,
        border: Border(
          bottom: BorderSide(color: PremiumColors.line),
        ),
      ),
      child: Row(
        children: [
          Text(
            'Workspace',
            style: PremiumType.body(
              12,
              color: PremiumColors.muted,
              weight: FontWeight.w500,
            ),
          ),
          const SizedBox(width: 7),
          const Icon(
            Icons.chevron_right_rounded,
            size: 16,
            color: PremiumColors.faint,
          ),
          const SizedBox(width: 3),
          Text(
            pageLabel,
            style: PremiumType.body(
              12,
              color: PremiumColors.ink,
              weight: FontWeight.w700,
            ),
          ),
          const SizedBox(width: 14),
          Text(
            '· $today',
            style: PremiumType.body(12, color: PremiumColors.faint),
          ),
          const Spacer(),
          _searchPill(),
          const SizedBox(width: 12),
          _gpsPill(),
          const SizedBox(width: 12),
          PremiumButton(
            label: 'New automation',
            icon: Icons.add_rounded,
            onPressed: _openCreateWizard,
            dark: false,
            compact: true,
          ),
        ],
      ),
    );
  }

  Widget _searchPill() {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(11),
        onTap: _openCommandPalette,
        child: Container(
          height: 38,
          width: 250,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: BoxDecoration(
            color: PremiumColors.card,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(color: PremiumColors.line),
          ),
          child: Row(
            children: [
              const Icon(
                Icons.search_rounded,
                size: 17,
                color: PremiumColors.muted,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Search places, rules…',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: PremiumType.body(
                    12,
                    color: PremiumColors.faint,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(
                  color: PremiumColors.paperDeep,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(color: PremiumColors.line),
                ),
                child: Text(
                  '⌘K',
                  style: PremiumType.body(
                    9.5,
                    color: PremiumColors.muted,
                    weight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _gpsPill() {
    return ValueListenableBuilder<bool>(
      valueListenable: LocationService.instance.isTracking,
      builder: (context, isTracking, _) {
        return Container(
          height: 38,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: BoxDecoration(
            color: PremiumColors.card,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(color: PremiumColors.line),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              _pulseDot(
                isTracking ? PremiumColors.forest : PremiumColors.faint,
                size: 7,
              ),
              const SizedBox(width: 7),
              Text(
                isTracking ? 'GPS live' : 'GPS paused',
                style: PremiumType.body(
                  11.5,
                  color: isTracking ? PremiumColors.forest : PremiumColors.muted,
                  weight: FontWeight.w700,
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  // ==========================================================================
  // MOBILE SHELL
  // ==========================================================================
  Widget _buildMobileLayout() {
    // [PREMIUM] The account menu subscribes to AuthProvider on its own instead
    // of rebuilding the entire mobile shell.
    return Scaffold(
      backgroundColor: PremiumColors.paper,
      appBar: AppBar(
        backgroundColor: PremiumColors.paper,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        toolbarHeight: 62,
        titleSpacing: 18,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.asset(
                'assets/images/logo.png',
                width: 30,
                height: 30,
                cacheWidth: 96,
                fit: BoxFit.contain,
                errorBuilder: (_, __, ___) => const Icon(
                  Icons.location_on_rounded,
                  color: PremiumColors.forest,
                ),
              ),
            ),
            const SizedBox(width: 8),
            RichText(
              text: const TextSpan(
                children: [
                  TextSpan(
                    text: 'Geo',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: PremiumColors.ink,
                      letterSpacing: -0.5,
                    ),
                  ),
                  TextSpan(
                    text: 'Buzz',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: PremiumColors.forest,
                      letterSpacing: -0.5,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          _gpsPill(),
          const SizedBox(width: 6),
          IconButton(
            tooltip: 'Search',
            onPressed: _openCommandPalette,
            icon: const Icon(Icons.search_rounded, size: 21),
          ),
          Consumer<AuthProvider>(
            builder: (context, authProvider, _) {
              final name = authProvider.userName ?? 'GeoBuzz';
              return PopupMenuButton<String>(
                tooltip: 'Account',
                onSelected: (value) {
                  if (value == 'settings') {
                    setState(() => _selectedIndex = 4);
                  } else if (value == 'logout') {
                    _logout();
                  }
                },
                itemBuilder: (_) => [
                  PopupMenuItem(
                    enabled: false,
                    child: Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: PremiumType.body(
                        12.5,
                        weight: FontWeight.w700,
                        color: PremiumColors.ink,
                      ),
                    ),
                  ),
                  const PopupMenuDivider(),
                  const PopupMenuItem(
                    value: 'settings',
                    child: Text('Settings'),
                  ),
                  const PopupMenuItem(
                    value: 'logout',
                    child: Text('Sign out'),
                  ),
                ],
                child: Padding(
                  padding: const EdgeInsets.only(right: 14, left: 4),
                  child: _initialsAvatar(name, size: 32),
                ),
              );
            },
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            const AlarmBanner(),
            Expanded(child: _buildBody(isDesktop: false)),
          ],
        ),
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: PremiumColors.card,
          border: Border(top: BorderSide(color: PremiumColors.line)),
        ),
        child: BottomNavigationBar(
          currentIndex: _selectedIndex.clamp(0, 4),
          onTap: (idx) => setState(() => _selectedIndex = idx),
          type: BottomNavigationBarType.fixed,
          backgroundColor: PremiumColors.card,
          elevation: 0,
          selectedItemColor: PremiumColors.forest,
          unselectedItemColor: PremiumColors.muted,
          selectedFontSize: 10.5,
          unselectedFontSize: 10.5,
          selectedLabelStyle: const TextStyle(fontWeight: FontWeight.w700),
          items: const [
            BottomNavigationBarItem(
              icon: Icon(Icons.home_outlined),
              label: 'Home',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.bolt_outlined),
              label: 'Rules',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.map_outlined),
              label: 'Map',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.insights_outlined),
              label: 'Activity',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.tune_rounded),
              label: 'Settings',
            ),
          ],
        ),
      ),
      floatingActionButton: (_selectedIndex == 0 || _selectedIndex == 1)
          ? FloatingActionButton(
              onPressed: _openCreateWizard,
              backgroundColor: PremiumColors.ink,
              foregroundColor: PremiumColors.cream,
              elevation: 2,
              child: const Icon(Icons.add_rounded),
            )
          : null,
    );
  }

  // ==========================================================================
  // BODY ROUTER
  // ==========================================================================
  Widget _buildBody({required bool isDesktop}) {
    // [PREMIUM] Provider subscriptions live inside this Builder, so only the
    // page body rebuilds when rules/history change — never the shell chrome
    // (sidebar, top bar, alarm banner).
    return Builder(
      builder: (context) {
        switch (_selectedIndex) {
          case 1:
            return _buildAutomationsView(context, isDesktop);
          case 2:
            return _buildMapView(context, isDesktop);
          case 3:
            return _buildActivityView(context, isDesktop);
          case 4:
            return _buildSettingsView(context, isDesktop);
          default:
            return _buildOverview(context, isDesktop);
        }
      },
    );
  }

  Widget _scrollContent({
    required bool isDesktop,
    required Widget child,
  }) {
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        isDesktop ? 34 : 18,
        isDesktop ? 28 : 16,
        isDesktop ? 34 : 18,
        isDesktop ? 48 : 96,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1360),
          child: child,
        ),
      ),
    );
  }

  Widget _pageHeader({
    required String eyebrow,
    required String title,
    required String subtitle,
    Widget? action,
    bool isDesktop = true,
  }) {
    final titleText = Text(
      title,
      style: PremiumType.display(
        isDesktop ? 38 : 31,
        weight: FontWeight.w600,
        height: 1.04,
      ),
    );
    final copy = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(eyebrow.toUpperCase(), style: PremiumType.eyebrow()),
        const SizedBox(height: 9),
        titleText,
        const SizedBox(height: 7),
        Text(
          subtitle,
          style: PremiumType.body(
            isDesktop ? 13.5 : 12.5,
            color: PremiumColors.muted,
            height: 1.5,
          ),
        ),
      ],
    );

    if (action == null) return copy;
    if (!isDesktop) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [copy, const SizedBox(height: 14), action],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(child: copy),
        const SizedBox(width: 24),
        action,
      ],
    );
  }

  // ==========================================================================
  // OVERVIEW
  // ==========================================================================
  Widget _buildOverview(BuildContext context, bool isDesktop) {
    final ruleProvider = context.watch<RuleProvider>();
    final historyProvider = context.watch<HistoryProvider>();
    final auth = context.watch<AuthProvider>();
    final rules = ruleProvider.rules;
    final activeRules = rules.where((rule) => rule.isActive).toList();
    final name = auth.userName?.trim().isNotEmpty == true
        ? auth.userName!.trim().split(' ').first
        : 'there';
    final today = DateTime.now();
    final todayCount = historyProvider.history.where((item) {
      final t = item.timestamp;
      return t.year == today.year &&
          t.month == today.month &&
          t.day == today.day;
    }).length;

    return _scrollContent(
      isDesktop: isDesktop,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pageHeader(
            eyebrow: DateFormat('EEEE, d MMMM').format(today),
            title: 'Good ${_dayPart()}, $name.',
            subtitle: activeRules.isEmpty
                ? 'A quiet start. Add a place and let GeoBuzz handle the routine.'
                : '${activeRules.length} ${activeRules.length == 1 ? "automation is" : "automations are"} standing by. Everything else can wait.',
            isDesktop: isDesktop,
            action: isDesktop
                ? Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      PremiumButton(
                        label: 'New automation',
                        icon: Icons.add_rounded,
                        onPressed: _openCreateWizard,
                        dark: false,
                      ),
                    ],
                  )
                : null,
          ),
          const SizedBox(height: 24),
          _buildEngineHero(activeRules, isDesktop),
          const SizedBox(height: 16),
          _buildStatsGrid(
            activeCount: activeRules.length,
            placeCount: rules.length,
            todayCount: todayCount,
            isDesktop: isDesktop,
          ),
          const SizedBox(height: 16),
          _responsivePair(
            isDesktop: isDesktop,
            leftFlex: 7,
            rightFlex: 5,
            left: _buildMapPanel(rules, isDesktop, height: isDesktop ? 356 : 236),
            right: _buildNextUpPanel(activeRules),
          ),
          const SizedBox(height: 16),
          _responsivePair(
            isDesktop: isDesktop,
            leftFlex: 7,
            rightFlex: 5,
            left: _buildPlacesPanel(rules, isDesktop),
            right: _buildActivityPanel(historyProvider.history, isDesktop),
          ),
          const SizedBox(height: 22),
          Center(
            child: Text(
              'GeoBuzz evaluates geofences on your device · your precise location never leaves this app',
              textAlign: TextAlign.center,
              style: PremiumType.body(
                10.5,
                color: PremiumColors.faint,
                height: 1.5,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _responsivePair({
    required bool isDesktop,
    required int leftFlex,
    required int rightFlex,
    required Widget left,
    required Widget right,
  }) {
    if (!isDesktop) {
      return Column(
        children: [
          left,
          const SizedBox(height: 14),
          right,
        ],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(flex: leftFlex, child: left),
        const SizedBox(width: 16),
        Expanded(flex: rightFlex, child: right),
      ],
    );
  }

  Widget _buildEngineHero(List<RuleModel> activeRules, bool isDesktop) {
    return PremiumPanel(
      dark: true,
      radius: 22,
      padding: EdgeInsets.all(isDesktop ? 28 : 20),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 680;
          final info = Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  _pulseDot(const Color(0xFF8FC7A8), size: 7),
                  const SizedBox(width: 8),
                  Text(
                    'LOCATION ENGINE',
                    style: PremiumType.eyebrow(
                      color: PremiumColors.creamMuted,
                      size: 9.5,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Text(
                activeRules.isEmpty
                    ? 'Listening, quietly.'
                    : activeRules.length == 1
                        ? 'One place is on your mind.'
                        : '${activeRules.length} places are on your mind.',
                style: PremiumType.display(
                  isDesktop ? 29 : 24,
                  color: PremiumColors.cream,
                  weight: FontWeight.w500,
                  height: 1.12,
                  letterSpacing: -0.4,
                ),
              ),
              const SizedBox(height: 9),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 480),
                child: Text(
                  'GeoBuzz watches the boundaries you set, on-device, and acts only when you cross one. No cloud polling, no noise.',
                  style: PremiumType.body(
                    12.5,
                    color: PremiumColors.creamMuted,
                    height: 1.55,
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _darkChip(
                    icon: Icons.gps_fixed_rounded,
                    label: '${activeRules.length} active',
                  ),
                  _darkChip(
                    icon: Icons.shield_outlined,
                    label: 'On-device',
                  ),
                  _darkChip(
                    icon: Icons.speed_rounded,
                    label: '±8 m signal',
                  ),
                ],
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Text(
                    'Background tracking',
                    style: PremiumType.body(
                      12.5,
                      color: PremiumColors.cream,
                      weight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(width: 10),
                  ValueListenableBuilder<bool>(
                    valueListenable: LocationService.instance.isTracking,
                    builder: (context, isTracking, _) {
                      return SizedBox(
                        height: 28,
                        width: 46,
                        child: FittedBox(
                          fit: BoxFit.contain,
                          child: Switch(
                            value: isTracking,
                            activeTrackColor: const Color(0xFF8FC7A8),
                            activeThumbColor: PremiumColors.darkPanel,
                            inactiveThumbColor: PremiumColors.creamMuted,
                            inactiveTrackColor:
                                Colors.white.withValues(alpha: 0.12),
                            trackOutlineColor:
                                WidgetStateProperty.all(Colors.transparent),
                            onChanged: _setTracking,
                          ),
                        ),
                      );
                    },
                  ),
                  const SizedBox(width: 6),
                  Text(
                    'Pause anytime',
                    style: PremiumType.body(
                      10.5,
                      color: PremiumColors.creamMuted.withValues(alpha: 0.72),
                    ),
                  ),
                ],
              ),
            ],
          );

          if (!wide) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                info,
                const SizedBox(height: 18),
                SizedBox(
                  height: 150,
                  width: double.infinity,
                  child: _RadarGraphic(
                    count: activeRules.length,
                    dark: true,
                  ),
                ),
              ],
            );
          }

          return Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(child: info),
              const SizedBox(width: 20),
              SizedBox(
                width: 232,
                height: 196,
                child: _RadarGraphic(
                  count: activeRules.length,
                  dark: true,
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _darkChip({required IconData icon, required String label}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(7),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: const Color(0xFF8FC7A8)),
          const SizedBox(width: 6),
          Text(
            label,
            style: PremiumType.body(
              10.5,
              color: PremiumColors.cream,
              weight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatsGrid({
    required int activeCount,
    required int placeCount,
    required int todayCount,
    required bool isDesktop,
  }) {
    final cards = [
      _statCard(
        label: 'ACTIVE AUTOMATIONS',
        value: activeCount.toString().padLeft(2, '0'),
        footnote: activeCount == 0 ? 'Nothing running' : 'Running quietly',
        icon: Icons.bolt_rounded,
        accent: PremiumColors.forest,
        soft: PremiumColors.forestSoft,
      ),
      _statCard(
        label: 'SAVED PLACES',
        value: placeCount.toString().padLeft(2, '0'),
        footnote: placeCount == 1 ? '1 place configured' : '$placeCount places configured',
        icon: Icons.bookmark_border_rounded,
        accent: PremiumColors.slate,
        soft: PremiumColors.slateSoft,
      ),
      _statCard(
        label: 'TRIGGERS TODAY',
        value: todayCount.toString().padLeft(2, '0'),
        footnote: todayCount == 0 ? 'No crossings yet' : 'Boundary crossings',
        icon: Icons.route_rounded,
        accent: PremiumColors.terracotta,
        soft: PremiumColors.terracottaSoft,
      ),
      _statCard(
        label: 'SIGNAL',
        value: '±8',
        suffix: 'm',
        footnote: 'High accuracy GPS',
        icon: Icons.gps_fixed_rounded,
        accent: PremiumColors.ochre,
        soft: PremiumColors.ochreSoft,
      ),
    ];

    if (!isDesktop) {
      return Column(
        children: [
          Row(
            children: [
              Expanded(child: cards[0]),
              const SizedBox(width: 10),
              Expanded(child: cards[1]),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: cards[2]),
              const SizedBox(width: 10),
              Expanded(child: cards[3]),
            ],
          ),
        ],
      );
    }

    return Row(
      children: [
        for (var i = 0; i < cards.length; i++) ...[
          if (i > 0) const SizedBox(width: 14),
          Expanded(child: cards[i]),
        ],
      ],
    );
  }

  Widget _statCard({
    required String label,
    required String value,
    required String footnote,
    required IconData icon,
    required Color accent,
    required Color soft,
    String? suffix,
  }) {
    return PremiumPanel(
      padding: const EdgeInsets.all(17),
      radius: 16,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: PremiumType.eyebrow(size: 8.8, letterSpacing: 1.15),
                ),
              ),
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: soft,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(icon, size: 15, color: accent),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                value,
                style: PremiumType.display(
                  32,
                  weight: FontWeight.w600,
                  height: 1,
                  letterSpacing: -1,
                ),
              ),
              if (suffix != null) ...[
                const SizedBox(width: 2),
                Text(
                  suffix,
                  style: PremiumType.display(
                    16,
                    color: PremiumColors.muted,
                    weight: FontWeight.w500,
                    letterSpacing: 0,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 6),
          Text(
            footnote,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: PremiumType.body(
              10.5,
              color: PremiumColors.muted,
              weight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMapPanel(
    List<RuleModel> rules,
    bool isDesktop, {
    required double height,
  }) {
    return PremiumPanel(
      padding: EdgeInsets.zero,
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: EdgeInsets.fromLTRB(
              isDesktop ? 22 : 16,
              isDesktop ? 18 : 14,
              isDesktop ? 16 : 12,
              12,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'LIVE MAP',
                        style: PremiumType.eyebrow(size: 8.8),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        'Your places, at a glance',
                        style: PremiumType.display(
                          isDesktop ? 20 : 17,
                          weight: FontWeight.w600,
                          letterSpacing: -0.3,
                        ),
                      ),
                    ],
                  ),
                ),
                TextButton(
                  onPressed: () => setState(() => _selectedIndex = 2),
                  style: TextButton.styleFrom(
                    foregroundColor: PremiumColors.forest,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text(
                    'Open map',
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          ClipRRect(
            borderRadius: const BorderRadius.vertical(
              bottom: Radius.circular(17),
            ),
            child: _PremiumMap(
              rules: rules,
              height: height,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNextUpPanel(List<RuleModel> activeRules) {
    return PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('UP NEXT', style: PremiumType.eyebrow(size: 8.8)),
                    const SizedBox(height: 3),
                    Text(
                      activeRules.isEmpty
                          ? 'Nothing scheduled'
                          : '${activeRules.length} ${activeRules.length == 1 ? "automation" : "automations"} ready',
                      style: PremiumType.display(
                        19,
                        weight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'View all automations',
                onPressed: () => setState(() => _selectedIndex = 1),
                icon: const Icon(
                  Icons.arrow_outward_rounded,
                  size: 18,
                  color: PremiumColors.muted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (activeRules.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(vertical: 22, horizontal: 16),
              decoration: BoxDecoration(
                color: PremiumColors.cardAlt,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: PremiumColors.line),
              ),
              child: Column(
                children: [
                  const Icon(
                    Icons.power_settings_new_rounded,
                    size: 24,
                    color: PremiumColors.faint,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'No automations are active',
                    textAlign: TextAlign.center,
                    style: PremiumType.body(
                      12.5,
                      weight: FontWeight.w700,
                      color: PremiumColors.ink,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'Create one to let your places do the remembering.',
                    textAlign: TextAlign.center,
                    style: PremiumType.body(
                      11,
                      color: PremiumColors.muted,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            )
          else
            ...activeRules.take(3).map((rule) => _nextUpRow(rule)),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: _openCreateWizard,
              icon: const Icon(Icons.add_rounded, size: 17),
              label: const Text('Create automation'),
              style: OutlinedButton.styleFrom(
                foregroundColor: PremiumColors.ink,
                side: const BorderSide(color: PremiumColors.lineStrong),
                padding: const EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(11),
                ),
                textStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _nextUpRow(RuleModel rule) {
    final accent = _actionColor(rule.action.type);
    final soft = _actionSoft(rule.action.type);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(
        color: PremiumColors.cardAlt,
        borderRadius: BorderRadius.circular(11),
        border: Border.all(color: PremiumColors.line),
      ),
      child: Row(
        children: [
          Container(
            width: 31,
            height: 31,
            decoration: BoxDecoration(
              color: soft,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(_actionIcon(rule.action.type), size: 16, color: accent),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  rule.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: PremiumType.body(
                    12,
                    weight: FontWeight.w700,
                    color: PremiumColors.ink,
                  ),
                ),
                const SizedBox(height: 1),
                Text(
                  _ruleSentence(rule),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: PremiumType.body(
                    10.5,
                    color: PremiumColors.muted,
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
            decoration: BoxDecoration(
              color: PremiumColors.forestSoft,
              borderRadius: BorderRadius.circular(5),
            ),
            child: Text(
              'ACTIVE',
              style: PremiumType.eyebrow(
                color: PremiumColors.forest,
                size: 7.5,
                letterSpacing: 0.8,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPlacesPanel(List<RuleModel> rules, bool isDesktop) {
    final visible = rules.take(5).toList();
    return PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('SAVED PLACES', style: PremiumType.eyebrow(size: 8.8)),
                    const SizedBox(height: 3),
                    Text(
                      rules.isEmpty ? 'No places yet' : 'The places that matter',
                      style: PremiumType.display(
                        19,
                        weight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: () => setState(() => _selectedIndex = 1),
                style: TextButton.styleFrom(
                  foregroundColor: PremiumColors.forest,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: const Text(
                  'View all',
                  style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (visible.isEmpty)
            _emptyInline(
              icon: Icons.add_location_alt_outlined,
              title: 'Your first place is waiting',
              body: 'Pin a location and choose what should happen when you arrive or leave.',
              actionLabel: 'Add a place',
              onAction: _openCreateWizard,
            )
          else
            ...visible.map((rule) => _placeRow(rule)),
        ],
      ),
    );
  }

  Widget _placeRow(RuleModel rule) {
    final accent = _actionColor(rule.action.type);
    final soft = _actionSoft(rule.action.type);
    return InkWell(
      onTap: () => _openCreateWizard(rule),
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: soft,
                borderRadius: BorderRadius.circular(9),
              ),
              child: Icon(_actionIcon(rule.action.type), size: 17, color: accent),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    rule.location.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: PremiumType.body(
                      12.5,
                      weight: FontWeight.w700,
                      color: rule.isActive ? PremiumColors.ink : PremiumColors.faint,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    '${rule.radius.toInt()} m · ${_formatActionHuman(rule.action)}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: PremiumType.body(10.5, color: PremiumColors.muted),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 25,
              width: 40,
              child: FittedBox(
                fit: BoxFit.contain,
                child: Switch(
                  value: rule.isActive,
                  activeTrackColor: PremiumColors.forest,
                  activeThumbColor: Colors.white,
                  inactiveThumbColor: PremiumColors.faint,
                  inactiveTrackColor: PremiumColors.paperDeep,
                  trackOutlineColor:
                      WidgetStateProperty.all(Colors.transparent),
                  onChanged: (value) =>
                      context.read<RuleProvider>().toggleRule(rule.id, value),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildActivityPanel(List<HistoryItem> history, bool isDesktop) {
    final recent = history.take(4).toList();
    return PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('RECENT ACTIVITY', style: PremiumType.eyebrow(size: 8.8)),
                    const SizedBox(height: 3),
                    Text(
                      'A quiet timeline',
                      style: PremiumType.display(
                        19,
                        weight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'View all activity',
                onPressed: () => setState(() => _selectedIndex = 3),
                icon: const Icon(
                  Icons.arrow_outward_rounded,
                  size: 18,
                  color: PremiumColors.muted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (recent.isEmpty)
            _emptyInline(
              icon: Icons.timeline_rounded,
              title: 'Nothing has happened yet',
              body: 'When you cross a boundary, the story will appear here.',
              actionLabel: null,
              onAction: null,
            )
          else
            ...recent.asMap().entries.map((entry) {
              final item = entry.value;
              final isLast = entry.key == recent.length - 1;
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Column(
                    children: [
                      Container(
                        width: 8,
                        height: 8,
                        margin: const EdgeInsets.only(top: 5),
                        decoration: BoxDecoration(
                          color: item.status == 'SUCCESS'
                              ? PremiumColors.forest
                              : PremiumColors.terracotta,
                          shape: BoxShape.circle,
                        ),
                      ),
                      if (!isLast)
                        Container(
                          width: 1,
                          height: 34,
                          color: PremiumColors.line,
                        ),
                    ],
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(bottom: isLast ? 0 : 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  item.ruleName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: PremiumType.body(
                                    12,
                                    weight: FontWeight.w700,
                                    color: PremiumColors.ink,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                _shortTime(item.timestamp),
                                style: PremiumType.body(
                                  10,
                                  color: PremiumColors.faint,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 1),
                          Text(
                            '${item.locationName} · ${item.message}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: PremiumType.body(
                              10.5,
                              color: PremiumColors.muted,
                              height: 1.4,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            }),
        ],
      ),
    );
  }

  Widget _emptyInline({
    required IconData icon,
    required String title,
    required String body,
    required String? actionLabel,
    required VoidCallback? onAction,
  }) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 20, horizontal: 16),
      decoration: BoxDecoration(
        color: PremiumColors.cardAlt,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: PremiumColors.line),
      ),
      child: Column(
        children: [
          Icon(icon, size: 24, color: PremiumColors.faint),
          const SizedBox(height: 8),
          Text(
            title,
            textAlign: TextAlign.center,
            style: PremiumType.body(
              12.5,
              weight: FontWeight.w700,
              color: PremiumColors.ink,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            body,
            textAlign: TextAlign.center,
            style: PremiumType.body(
              11,
              color: PremiumColors.muted,
              height: 1.4,
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 12),
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(
                foregroundColor: PremiumColors.forest,
                minimumSize: Size.zero,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(
                actionLabel,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  // ==========================================================================
  // AUTOMATIONS
  // ==========================================================================
  Widget _buildAutomationsView(BuildContext context, bool isDesktop) {
    final ruleProvider = context.watch<RuleProvider>();
    final rules = ruleProvider.rules.where((rule) {
      final query = _automationQuery.trim().toLowerCase();
      final matchesQuery = query.isEmpty ||
          rule.name.toLowerCase().contains(query) ||
          rule.location.name.toLowerCase().contains(query);
      if (!matchesQuery) return false;

      switch (_automationFilter) {
        case 'Active':
          return rule.isActive;
        case 'Paused':
          return !rule.isActive;
        case 'Alarms':
          return rule.action.type == ActionType.alarm;
        case 'Sound':
          return rule.action.type == ActionType.soundProfile;
        case 'Reminders':
          return rule.action.type == ActionType.reminder;
        default:
          return true;
      }
    }).toList();

    return _scrollContent(
      isDesktop: isDesktop,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pageHeader(
            eyebrow: 'WORKSPACE',
            title: 'Automations.',
            subtitle:
                '${ruleProvider.activeCount} active · ${ruleProvider.rules.length} total · built for the way you move.',
            isDesktop: isDesktop,
            action: PremiumButton(
              label: 'New automation',
              icon: Icons.add_rounded,
              onPressed: _openCreateWizard,
              dark: false,
            ),
          ),
          const SizedBox(height: 22),
          _buildAutomationToolbar(),
          const SizedBox(height: 16),
          if (rules.isEmpty)
            _buildEmptyAutomations()
          else
            ...rules.map((rule) => _automationCard(rule)),
          const SizedBox(height: 18),
          _buildTemplatesStrip(),
        ],
      ),
    );
  }

  Widget _buildAutomationToolbar() {
    return LayoutBuilder(
      builder: (context, constraints) {
        final search = Container(
          height: 42,
          decoration: BoxDecoration(
            color: PremiumColors.card,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(color: PremiumColors.line),
          ),
          child: TextField(
            controller: _searchController,
            onChanged: (value) => setState(() => _automationQuery = value),
            style: PremiumType.body(12.5, color: PremiumColors.ink),
            decoration: InputDecoration(
              hintText: 'Search automations or places…',
              hintStyle: PremiumType.body(12.5, color: PremiumColors.faint),
              prefixIcon: const Icon(
                Icons.search_rounded,
                size: 18,
                color: PremiumColors.muted,
              ),
              border: InputBorder.none,
              enabledBorder: InputBorder.none,
              focusedBorder: InputBorder.none,
              contentPadding: const EdgeInsets.symmetric(vertical: 11),
            ),
          ),
        );
        final filters = SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final filter in const [
                'All',
                'Active',
                'Paused',
                'Alarms',
                'Sound',
                'Reminders',
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 7),
                  child: _filterPill(
                    label: filter,
                    selected: _automationFilter == filter,
                    onTap: () => setState(() => _automationFilter = filter),
                  ),
                ),
            ],
          ),
        );

        if (constraints.maxWidth < 760) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [search, const SizedBox(height: 10), filters],
          );
        }
        return Row(
          children: [
            SizedBox(width: 330, child: search),
            const SizedBox(width: 14),
            Expanded(child: filters),
          ],
        );
      },
    );
  }

  Widget _filterPill({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(9),
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? PremiumColors.ink : PremiumColors.card,
            borderRadius: BorderRadius.circular(9),
            border: Border.all(
              color: selected ? PremiumColors.ink : PremiumColors.line,
            ),
          ),
          child: Text(
            label,
            style: PremiumType.body(
              11,
              color: selected ? PremiumColors.cream : PremiumColors.inkSoft,
              weight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }

  Widget _automationCard(RuleModel rule) {
    final accent = _actionColor(rule.action.type);
    final soft = _actionSoft(rule.action.type);
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => _openCreateWizard(rule),
          child: Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: PremiumColors.card,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: PremiumColors.line),
              boxShadow: [
                BoxShadow(
                  color: PremiumColors.ink.withValues(alpha: 0.025),
                  blurRadius: 16,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: soft,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(_actionIcon(rule.action.type), color: accent, size: 21),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              rule.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: PremiumType.body(
                                14,
                                weight: FontWeight.w700,
                                color: rule.isActive
                                    ? PremiumColors.ink
                                    : PremiumColors.faint,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: rule.isActive
                                  ? PremiumColors.forestSoft
                                  : PremiumColors.paperDeep,
                              borderRadius: BorderRadius.circular(5),
                            ),
                            child: Text(
                              rule.isActive ? 'ACTIVE' : 'PAUSED',
                              style: PremiumType.eyebrow(
                                color: rule.isActive
                                    ? PremiumColors.forest
                                    : PremiumColors.muted,
                                size: 7.5,
                                letterSpacing: 0.8,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        _ruleSentence(rule),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: PremiumType.body(
                          11.5,
                          color: PremiumColors.muted,
                          height: 1.4,
                        ),
                      ),
                      const SizedBox(height: 5),
                      Row(
                        children: [
                          const Icon(
                            Icons.place_outlined,
                            size: 12,
                            color: PremiumColors.faint,
                          ),
                          const SizedBox(width: 3),
                          Flexible(
                            child: Text(
                              '${rule.location.name} · ${rule.radius.toInt()} m radius · ${rule.trigger.type.displayName}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: PremiumType.body(
                                10.5,
                                color: PremiumColors.faint,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                SizedBox(
                  height: 27,
                  width: 44,
                  child: FittedBox(
                    fit: BoxFit.contain,
                    child: Switch(
                      value: rule.isActive,
                      activeTrackColor: PremiumColors.forest,
                      activeThumbColor: Colors.white,
                      inactiveThumbColor: PremiumColors.faint,
                      inactiveTrackColor: PremiumColors.paperDeep,
                      trackOutlineColor:
                          WidgetStateProperty.all(Colors.transparent),
                      onChanged: (value) => context
                          .read<RuleProvider>()
                          .toggleRule(rule.id, value),
                    ),
                  ),
                ),
                PopupMenuButton<String>(
                  tooltip: 'Automation options',
                  color: PremiumColors.card,
                  onSelected: (value) {
                    switch (value) {
                      case 'edit':
                        _openCreateWizard(rule);
                        break;
                      case 'test':
                        _testRule(rule);
                        break;
                      case 'delete':
                        _confirmDelete(rule);
                        break;
                    }
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'edit', child: Text('Edit')),
                    PopupMenuItem(value: 'test', child: Text('Test trigger')),
                    PopupMenuItem(value: 'delete', child: Text('Delete')),
                  ],
                  icon: const Icon(
                    Icons.more_horiz_rounded,
                    size: 19,
                    color: PremiumColors.muted,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildEmptyAutomations() {
    return PremiumPanel(
      padding: const EdgeInsets.symmetric(vertical: 46, horizontal: 24),
      radius: 18,
      child: Column(
        children: [
          Container(
            width: 54,
            height: 54,
            decoration: BoxDecoration(
              color: PremiumColors.forestSoft,
              borderRadius: BorderRadius.circular(16),
            ),
            child: const Icon(
              Icons.bolt_rounded,
              color: PremiumColors.forest,
              size: 26,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Your first automation starts here',
            textAlign: TextAlign.center,
            style: PremiumType.display(22, weight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          Text(
            'Choose a place, a boundary and an action. GeoBuzz does the rest — quietly.',
            textAlign: TextAlign.center,
            style: PremiumType.body(
              12.5,
              color: PremiumColors.muted,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 18),
          PremiumButton(
            label: 'Create automation',
            icon: Icons.add_rounded,
            onPressed: _openCreateWizard,
            dark: false,
          ),
        ],
      ),
    );
  }

  Widget _buildTemplatesStrip() {
    final templates = [
      ('Work silence', 'Office · arrive → silent', Icons.volume_off_rounded, PremiumColors.forest, PremiumColors.forestSoft),
      ('Bus stop alert', 'Transit · approach → alarm', Icons.alarm_rounded, PremiumColors.terracotta, PremiumColors.terracottaSoft),
      ('Home Wi-Fi', 'Home · arrive → Wi-Fi', Icons.wifi_rounded, PremiumColors.slate, PremiumColors.slateSoft),
      ('Grocery note', 'Market · arrive → reminder', Icons.notifications_active_rounded, PremiumColors.ochre, PremiumColors.ochreSoft),
    ];

    return PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 17, 20, 18),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('START FROM A TEMPLATE', style: PremiumType.eyebrow(size: 8.8)),
                    const SizedBox(height: 3),
                    Text(
                      'Popular routines, one tap away',
                      style: PremiumType.display(18, weight: FontWeight.w600, letterSpacing: -0.3),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 9,
            runSpacing: 9,
            children: templates.map((template) {
              return InkWell(
                borderRadius: BorderRadius.circular(10),
                onTap: _openCreateWizard,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: PremiumColors.cardAlt,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: PremiumColors.line),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 28,
                        height: 28,
                        decoration: BoxDecoration(
                          color: template.$5,
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: Icon(template.$3, size: 14, color: template.$4),
                      ),
                      const SizedBox(width: 9),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            template.$1,
                            style: PremiumType.body(
                              11.5,
                              weight: FontWeight.w700,
                              color: PremiumColors.ink,
                            ),
                          ),
                          const SizedBox(height: 1),
                          Text(
                            template.$2,
                            style: PremiumType.body(
                              9.5,
                              color: PremiumColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Future<void> _testRule(RuleModel rule) async {
    final event = switch (rule.trigger.type) {
      TriggerType.exit => 'EXIT',
      TriggerType.near => 'NEAR',
      _ => 'ENTER',
    };
    await RuleEngine.instance.simulateTrigger(rule, event);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: PremiumColors.ink,
        content: Text('Tested "${rule.name}" — $event event recorded.'),
      ),
    );
  }

  Future<void> _confirmDelete(RuleModel rule) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: PremiumColors.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: Text(
          'Delete automation?',
          style: PremiumType.display(21, weight: FontWeight.w600),
        ),
        content: Text(
          '"${rule.name}" will be removed from this device and the cloud.',
          style: PremiumType.body(13, color: PremiumColors.muted, height: 1.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: FilledButton.styleFrom(
              backgroundColor: PremiumColors.danger,
              foregroundColor: Colors.white,
            ),
            child: const Text('Delete'),
          ),
        ],
      ),
    );

    if (confirmed == true && mounted) {
      await context.read<RuleProvider>().deleteRule(rule.id);
    }
  }

  // ==========================================================================
  // MAP
  // ==========================================================================
  Widget _buildMapView(BuildContext context, bool isDesktop) {
    final rules = context.watch<RuleProvider>().rules;
    final listPanel = PremiumPanel(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('PLACES ON THE MAP', style: PremiumType.eyebrow(size: 8.8)),
          const SizedBox(height: 4),
          Text(
            '${rules.length} ${rules.length == 1 ? "place" : "places"}',
            style: PremiumType.display(19, weight: FontWeight.w600, letterSpacing: -0.3),
          ),
          const SizedBox(height: 10),
          if (rules.isEmpty)
            _emptyInline(
              icon: Icons.map_outlined,
              title: 'No places pinned',
              body: 'Add a place to see its boundary on the map.',
              actionLabel: 'Add a place',
              onAction: _openCreateWizard,
            )
          else
            ...rules.map((rule) {
              final accent = _actionColor(rule.action.type);
              final soft = _actionSoft(rule.action.type);
              return Padding(
                padding: const EdgeInsets.only(bottom: 7),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
                  decoration: BoxDecoration(
                    color: PremiumColors.cardAlt,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: PremiumColors.line),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 29,
                        height: 29,
                        decoration: BoxDecoration(
                          color: soft,
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: Icon(_actionIcon(rule.action.type), size: 14, color: accent),
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              rule.location.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: PremiumType.body(
                                11.5,
                                weight: FontWeight.w700,
                                color: PremiumColors.ink,
                              ),
                            ),
                            Text(
                              '${rule.radius.toInt()} m · ${rule.trigger.type.displayName}',
                              style: PremiumType.body(9.5, color: PremiumColors.muted),
                            ),
                          ],
                        ),
                      ),
                      if (rule.isActive)
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(
                            color: PremiumColors.forest,
                            shape: BoxShape.circle,
                          ),
                        ),
                    ],
                  ),
                ),
              );
            }),
        ],
      ),
    );

    final map = _buildMapPanel(
      rules,
      isDesktop,
      height: isDesktop ? 560 : 330,
    );

    return _scrollContent(
      isDesktop: isDesktop,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pageHeader(
            eyebrow: 'LIVE GEOGRAPHY',
            title: 'The map.',
            subtitle:
                'Every place you care about, its boundary, and where you are right now.',
            isDesktop: isDesktop,
            action: PremiumButton(
              label: 'New automation',
              icon: Icons.add_rounded,
              onPressed: _openCreateWizard,
              dark: false,
            ),
          ),
          const SizedBox(height: 20),
          if (!isDesktop) ...[
            map,
            const SizedBox(height: 14),
            listPanel,
          ] else
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(width: 290, child: listPanel),
                const SizedBox(width: 16),
                Expanded(child: map),
              ],
            ),
        ],
      ),
    );
  }

  // ==========================================================================
  // ACTIVITY
  // ==========================================================================
  Widget _buildActivityView(BuildContext context, bool isDesktop) {
    final provider = context.watch<HistoryProvider>();
    final history = provider.history;
    final groups = <String, List<HistoryItem>>{};
    for (final item in history) {
      final key = DateFormat('EEEE, d MMMM').format(item.timestamp);
      groups.putIfAbsent(key, () => []).add(item);
    }

    return _scrollContent(
      isDesktop: isDesktop,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pageHeader(
            eyebrow: 'AUDIT TRAIL',
            title: 'Activity.',
            subtitle:
                'Every trigger, test and boundary crossing — stored locally first, synced when you are online.',
            isDesktop: isDesktop,
            action: history.isEmpty
                ? null
                : OutlinedButton.icon(
                    onPressed: _confirmClearHistory,
                    icon: const Icon(Icons.delete_outline_rounded, size: 16),
                    label: const Text('Clear history'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: PremiumColors.danger,
                      side: const BorderSide(color: PremiumColors.lineStrong),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 11,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(11),
                      ),
                      textStyle: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
          ),
          const SizedBox(height: 18),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final entry in const [
                ('ALL', 'All events'),
                ('SOUND_PROFILE', 'Sound'),
                ('ALARM', 'Alarms'),
                ('REMINDER', 'Reminders'),
                ('WIFI', 'Wi-Fi'),
                ('BLUETOOTH', 'Bluetooth'),
              ])
                _filterPill(
                  label: entry.$2,
                  selected: provider.filterType == entry.$1,
                  onTap: () => provider.setFilter(entry.$1),
                ),
            ],
          ),
          const SizedBox(height: 18),
          if (provider.isLoading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 60),
              child: Center(
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: PremiumColors.forest,
                ),
              ),
            )
          else if (history.isEmpty)
            PremiumPanel(
              padding: const EdgeInsets.symmetric(vertical: 44, horizontal: 24),
              child: Column(
                children: [
                  const Icon(
                    Icons.timeline_rounded,
                    size: 32,
                    color: PremiumColors.faint,
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'No activity yet',
                    style: PremiumType.display(21, weight: FontWeight.w600),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    'Cross a boundary or test an automation and it will appear here.',
                    textAlign: TextAlign.center,
                    style: PremiumType.body(12, color: PremiumColors.muted),
                  ),
                  const SizedBox(height: 14),
                  PremiumButton(
                    label: 'Test an automation',
                    onPressed: () => setState(() => _selectedIndex = 1),
                    compact: true,
                  ),
                ],
              ),
            )
          else
            ...groups.entries.map((group) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(bottom: 9, top: 4),
                    child: Text(
                      group.key.toUpperCase(),
                      style: PremiumType.eyebrow(size: 8.8),
                    ),
                  ),
                  ...group.value.map((item) => _activityCard(item)),
                  const SizedBox(height: 14),
                ],
              );
            }),
        ],
      ),
    );
  }

  Widget _activityCard(HistoryItem item) {
    final success = item.status == 'SUCCESS';
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: PremiumPanel(
        padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 13),
        radius: 13,
        shadow: false,
        child: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: success ? PremiumColors.forestSoft : PremiumColors.dangerSoft,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(
                success ? Icons.check_rounded : Icons.priority_high_rounded,
                size: 16,
                color: success ? PremiumColors.forest : PremiumColors.danger,
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          item.ruleName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: PremiumType.body(
                            12.5,
                            weight: FontWeight.w700,
                            color: PremiumColors.ink,
                          ),
                        ),
                      ),
                      const SizedBox(width: 7),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: PremiumColors.paperDeep,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          item.triggerType,
                          style: PremiumType.eyebrow(
                            color: PremiumColors.muted,
                            size: 7,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${item.locationName} · ${item.message}',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: PremiumType.body(
                      10.5,
                      color: PremiumColors.muted,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Text(
              DateFormat('h:mm a').format(item.timestamp),
              style: PremiumType.body(10, color: PremiumColors.faint),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmClearHistory() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: PremiumColors.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: Text(
          'Clear all activity?',
          style: PremiumType.display(21, weight: FontWeight.w600),
        ),
        content: Text(
          'This removes every recorded trigger from this device and the cloud. It cannot be undone.',
          style: PremiumType.body(13, color: PremiumColors.muted, height: 1.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: FilledButton.styleFrom(
              backgroundColor: PremiumColors.danger,
              foregroundColor: Colors.white,
            ),
            child: const Text('Clear'),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await context.read<HistoryProvider>().clearAllHistory();
    }
  }

  // ==========================================================================
  // SETTINGS
  // ==========================================================================
  Widget _buildSettingsView(BuildContext context, bool isDesktop) {
    final auth = context.watch<AuthProvider>();
    final name = auth.userName ?? 'GeoBuzz member';
    final email = auth.userEmail ?? '—';

    final profile = PremiumPanel(
      dark: true,
      padding: const EdgeInsets.all(24),
      radius: 20,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _initialsAvatar(name, size: 52, dark: true),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: PremiumType.display(
                        21,
                        color: PremiumColors.cream,
                        weight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: PremiumType.body(
                        11.5,
                        color: PremiumColors.creamMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              _darkChip(icon: Icons.verified_user_outlined, label: 'Signed in'),
              const SizedBox(width: 8),
              _darkChip(icon: Icons.shield_outlined, label: 'Private by design'),
            ],
          ),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: _logout,
              icon: const Icon(Icons.logout_rounded, size: 16),
              label: const Text('Sign out'),
              style: OutlinedButton.styleFrom(
                foregroundColor: PremiumColors.cream,
                side: BorderSide(
                  color: Colors.white.withValues(alpha: 0.18),
                ),
                padding: const EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(11),
                ),
                textStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
    );

    final preferences = PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 12),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('LOCATION ENGINE', style: PremiumType.eyebrow(size: 8.8)),
          const SizedBox(height: 12),
          ValueListenableBuilder<bool>(
            valueListenable: LocationService.instance.isTracking,
            builder: (context, isTracking, _) {
              return _settingsRow(
                icon: Icons.gps_fixed_rounded,
                title: 'High precision location',
                subtitle: isTracking
                    ? 'Continuous ±8 m accuracy evaluation'
                    : 'Tracking is paused',
                trailing: SizedBox(
                  height: 27,
                  width: 44,
                  child: FittedBox(
                    fit: BoxFit.contain,
                    child: Switch(
                      value: isTracking,
                      activeTrackColor: PremiumColors.forest,
                      activeThumbColor: Colors.white,
                      inactiveThumbColor: PremiumColors.faint,
                      inactiveTrackColor: PremiumColors.paperDeep,
                      trackOutlineColor:
                          WidgetStateProperty.all(Colors.transparent),
                      onChanged: _setTracking,
                    ),
                  ),
                ),
              );
            },
          ),
          _settingsRow(
            icon: Icons.battery_charging_full_rounded,
            title: 'Background service',
            subtitle: 'Keeps geofences reliable when the app is closed',
            trailing: _statusTag('On device'),
          ),
          _settingsRow(
            icon: Icons.do_not_disturb_on_outlined,
            title: 'Do Not Disturb access',
            subtitle: 'Required to switch sound profiles automatically',
            trailing: _statusTag('Grant on device'),
          ),
        ],
      ),
    );

    final about = PremiumPanel(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 12),
      radius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('ABOUT GEOBUZZ', style: PremiumType.eyebrow(size: 8.8)),
          const SizedBox(height: 12),
          _settingsRow(
            icon: Icons.lock_outline_rounded,
            title: 'Privacy notice',
            subtitle: 'How location data stays under your control',
            onTap: () => _showInfoDialog(
              title: 'Private by design',
              body:
                  'GeoBuzz processes geofences and automations entirely on your device. Your precise location history is never sold, tracked or shared with third parties. Cloud sync only stores the automations and activity you choose to keep.',
            ),
          ),
          _settingsRow(
            icon: Icons.article_outlined,
            title: 'Terms of use',
            subtitle: 'The short, readable version',
            onTap: () => _showInfoDialog(
              title: 'Terms of use',
              body:
                  'Use GeoBuzz safely and lawfully. Location automations are convenience features, not safety-critical systems. Always pay attention to your surroundings and never rely on an alarm as your only reminder.',
            ),
          ),
          _settingsRow(
            icon: Icons.info_outline_rounded,
            title: 'Version',
            subtitle: 'GeoBuzz 1.0 · Flutter + React',
            trailing: _statusTag('Up to date'),
          ),
        ],
      ),
    );

    return _scrollContent(
      isDesktop: isDesktop,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pageHeader(
            eyebrow: 'SYSTEM',
            title: 'Settings.',
            subtitle:
                'Your account, your device permissions and the quiet machinery behind GeoBuzz.',
            isDesktop: isDesktop,
          ),
          const SizedBox(height: 20),
          if (!isDesktop) ...[
            profile,
            const SizedBox(height: 14),
            preferences,
            const SizedBox(height: 14),
            about,
          ] else
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(width: 330, child: profile),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    children: [
                      preferences,
                      const SizedBox(height: 14),
                      about,
                    ],
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _settingsRow({
    required IconData icon,
    required String title,
    required String subtitle,
    Widget? trailing,
    VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 11),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: PremiumColors.cardAlt,
                borderRadius: BorderRadius.circular(9),
                border: Border.all(color: PremiumColors.line),
              ),
              child: Icon(icon, size: 17, color: PremiumColors.forest),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: PremiumType.body(
                      12.5,
                      weight: FontWeight.w700,
                      color: PremiumColors.ink,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    subtitle,
                    style: PremiumType.body(
                      10.5,
                      color: PremiumColors.muted,
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
            if (trailing != null) ...[
              const SizedBox(width: 8),
              trailing,
            ] else if (onTap != null)
              const Icon(
                Icons.chevron_right_rounded,
                size: 18,
                color: PremiumColors.faint,
              ),
          ],
        ),
      ),
    );
  }

  Widget _statusTag(String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: PremiumColors.forestSoft,
        borderRadius: BorderRadius.circular(5),
      ),
      child: Text(
        label,
        style: PremiumType.eyebrow(
          color: PremiumColors.forest,
          size: 7.5,
          letterSpacing: 0.5,
        ),
      ),
    );
  }

  void _showInfoDialog({required String title, required String body}) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: PremiumColors.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: Text(
          title,
          style: PremiumType.display(21, weight: FontWeight.w600),
        ),
        content: Text(
          body,
          style: PremiumType.body(13, color: PremiumColors.muted, height: 1.55),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  // ==========================================================================
  // SHARED HELPERS
  // ==========================================================================
  String _dayPart() {
    final hour = DateTime.now().hour;
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  }

  String _shortTime(DateTime timestamp) {
    final now = DateTime.now();
    final diff = now.difference(timestamp);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    return DateFormat('d MMM').format(timestamp);
  }

  String _ruleSentence(RuleModel rule) {
    final trigger = switch (rule.trigger.type) {
      TriggerType.enter => 'When you arrive at',
      TriggerType.exit => 'When you leave',
      TriggerType.enterAndExit => 'When you arrive at or leave',
      TriggerType.near => 'When you approach',
    };
    final action = _lowerFirst(_formatActionHuman(rule.action));
    return '$trigger ${rule.location.name}, $action.';
  }

  String _lowerFirst(String value) {
    if (value.isEmpty) return value;
    return value[0].toLowerCase() + value.substring(1);
  }

  String _formatActionHuman(RuleAction action) {
    switch (action.type) {
      case ActionType.alarm:
        return 'ring an alarm for ${action.alarmDurationSeconds}s';
      case ActionType.soundProfile:
        return 'switch to ${_titleCase(action.soundProfileMode ?? "silent")}';
      case ActionType.wifi:
        return 'open Wi-Fi controls';
      case ActionType.bluetooth:
        return 'open Bluetooth controls';
      case ActionType.reminder:
        return action.reminderTitle?.isNotEmpty == true
            ? 'send “${action.reminderTitle}”'
            : 'send a reminder';
    }
  }

  String _titleCase(String value) {
    if (value.isEmpty) return value;
    return value[0].toUpperCase() + value.substring(1).toLowerCase();
  }

  IconData _actionIcon(ActionType type) {
    switch (type) {
      case ActionType.alarm:
        return Icons.alarm_rounded;
      case ActionType.soundProfile:
        return Icons.volume_off_rounded;
      case ActionType.wifi:
        return Icons.wifi_rounded;
      case ActionType.bluetooth:
        return Icons.bluetooth_rounded;
      case ActionType.reminder:
        return Icons.notifications_active_rounded;
    }
  }

  Color _actionColor(ActionType type) {
    switch (type) {
      case ActionType.alarm:
        return PremiumColors.terracotta;
      case ActionType.soundProfile:
        return PremiumColors.forest;
      case ActionType.wifi:
        return PremiumColors.slate;
      case ActionType.bluetooth:
        return PremiumColors.ochre;
      case ActionType.reminder:
        return PremiumColors.forest;
    }
  }

  Color _actionSoft(ActionType type) {
    switch (type) {
      case ActionType.alarm:
        return PremiumColors.terracottaSoft;
      case ActionType.soundProfile:
        return PremiumColors.forestSoft;
      case ActionType.wifi:
        return PremiumColors.slateSoft;
      case ActionType.bluetooth:
        return PremiumColors.ochreSoft;
      case ActionType.reminder:
        return PremiumColors.forestSoft;
    }
  }

  Widget _pulseDot(Color color, {double size = 8}) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.4),
            blurRadius: 6,
            spreadRadius: 1,
          ),
        ],
      ),
    );
  }

  Widget _initialsAvatar(String name, {double size = 36, bool dark = false}) {
    final parts = name.trim().split(RegExp(r'\s+'));
    final initials = parts
        .take(2)
        .where((part) => part.isNotEmpty)
        .map((part) => part[0].toUpperCase())
        .join();
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: dark
            ? Colors.white.withValues(alpha: 0.12)
            : PremiumColors.forestSoft,
        borderRadius: BorderRadius.circular(size * 0.28),
        border: dark
            ? Border.all(color: Colors.white.withValues(alpha: 0.10))
            : null,
      ),
      child: Center(
        child: Text(
          initials.isEmpty ? 'G' : initials,
          style: TextStyle(
            fontSize: size * 0.36,
            fontWeight: FontWeight.w800,
            color: dark ? PremiumColors.cream : PremiumColors.forest,
          ),
        ),
      ),
    );
  }
}

// ============================================================================
// [PREMIUM] LIVE MAP
// ============================================================================
class _PremiumMap extends StatefulWidget {
  const _PremiumMap({
    required this.rules,
    required this.height,
  });

  final List<RuleModel> rules;
  final double height;

  @override
  State<_PremiumMap> createState() => _PremiumMapState();
}

class _PremiumMapState extends State<_PremiumMap> {
  final MapController _mapController = MapController();
  Position? _position;
  DateTime _lastPositionAt = DateTime.fromMillisecondsSinceEpoch(0);

  @override
  void initState() {
    super.initState();
    _position = LocationService.instance.currentPosition.value;
    // [PREMIUM] Listen directly instead of rebuilding the whole FlutterMap on
    // every GPS tick. Small movements (<5 m) are ignored, and updates are
    // capped to roughly one per second.
    LocationService.instance.currentPosition.addListener(_onPosition);
  }

  void _onPosition() {
    final next = LocationService.instance.currentPosition.value;
    if (next == null) return;

    final now = DateTime.now();
    final previous = _position;
    final movedEnough = previous == null ||
        (next.latitude - previous.latitude).abs() > 0.00005 ||
        (next.longitude - previous.longitude).abs() > 0.00005;
    final waitedEnough =
        now.difference(_lastPositionAt) > const Duration(milliseconds: 900);

    if (previous == null || (movedEnough && waitedEnough)) {
      _lastPositionAt = now;
      if (mounted) setState(() => _position = next);
    }
  }

  @override
  void dispose() {
    LocationService.instance.currentPosition.removeListener(_onPosition);
    _mapController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final position = _position;
    final userLocation = position != null
        ? LatLng(position.latitude, position.longitude)
        : const LatLng(12.9716, 77.5946);
    final activeRules = widget.rules.where((rule) => rule.isActive).toList();
    final center = activeRules.isNotEmpty
        ? LatLng(
            activeRules.first.location.latitude,
            activeRules.first.location.longitude,
          )
        : userLocation;

    return RepaintBoundary(
      child: SizedBox(
          height: widget.height,
          child: Stack(
            children: [
              FlutterMap(
                mapController: _mapController,
                options: MapOptions(
                  initialCenter: center,
                  initialZoom: activeRules.isEmpty ? 14.5 : 13.8,
                  minZoom: 3,
                  maxZoom: 19,
                  interactionOptions: const InteractionOptions(
                    flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
                  ),
                ),
                children: [
                  // [PREMIUM] OpenStreetMap tiles are free and keyless. CARTO's
                  // basemaps now render an "API KEY REQUIRED" watermark without
                  // an account, which is what broke the live map. A light
                  // desaturation keeps the editorial paper palette.
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'com.geobuzz.geobuzz',
                    maxNativeZoom: 19,
                    tileBuilder: (context, tileWidget, tile) => ColorFiltered(
                      colorFilter: const ColorFilter.matrix(<double>[
                        0.4885, 0.4648, 0.0468, 0, 0,
                        0.1385, 0.8148, 0.0468, 0, 0,
                        0.1385, 0.4648, 0.3968, 0, 0,
                        0, 0, 0, 1, 0,
                      ]),
                      child: tileWidget,
                    ),
                  ),
                  CircleLayer(
                    circles: [
                      CircleMarker(
                        point: userLocation,
                        radius: 55,
                        useRadiusInMeter: true,
                        color: PremiumColors.forest.withValues(alpha: 0.10),
                        borderColor: PremiumColors.forest.withValues(alpha: 0.55),
                        borderStrokeWidth: 1.2,
                      ),
                      ...activeRules.map(
                        (rule) => CircleMarker(
                          point: LatLng(
                            rule.location.latitude,
                            rule.location.longitude,
                          ),
                          radius: rule.radius,
                          useRadiusInMeter: true,
                          color: _mapRuleColor(rule).withValues(alpha: 0.10),
                          borderColor:
                              _mapRuleColor(rule).withValues(alpha: 0.55),
                          borderStrokeWidth: 1.4,
                        ),
                      ),
                    ],
                  ),
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: userLocation,
                        width: 38,
                        height: 38,
                        child: Center(
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              Container(
                                width: 30,
                                height: 30,
                                decoration: BoxDecoration(
                                  color: PremiumColors.forest
                                      .withValues(alpha: 0.18),
                                  shape: BoxShape.circle,
                                ),
                              ),
                              Container(
                                width: 14,
                                height: 14,
                                decoration: BoxDecoration(
                                  color: PremiumColors.forest,
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: Colors.white,
                                    width: 2.5,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: PremiumColors.forest
                                          .withValues(alpha: 0.35),
                                      blurRadius: 8,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      ...activeRules.map(
                        (rule) => Marker(
                          point: LatLng(
                            rule.location.latitude,
                            rule.location.longitude,
                          ),
                          width: 30,
                          height: 30,
                          child: Container(
                            decoration: BoxDecoration(
                              color: PremiumColors.card,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: _mapRuleColor(rule),
                                width: 1.8,
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: PremiumColors.ink
                                      .withValues(alpha: 0.14),
                                  blurRadius: 6,
                                  offset: const Offset(0, 2),
                                ),
                              ],
                            ),
                            child: Icon(
                              Icons.place_rounded,
                              color: _mapRuleColor(rule),
                              size: 16,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              Positioned(
                top: 12,
                left: 12,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: PremiumColors.card.withValues(alpha: 0.94),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: PremiumColors.line),
                    boxShadow: [
                      BoxShadow(
                        color: PremiumColors.ink.withValues(alpha: 0.08),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _pulseDot(PremiumColors.forest, size: 6),
                      const SizedBox(width: 6),
                      Text(
                        position != null ? 'Live location' : 'Bengaluru, IN',
                        style: PremiumType.body(
                          10.5,
                          color: PremiumColors.ink,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Positioned(
                top: 12,
                right: 12,
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(8),
                    onTap: () => _mapController.move(userLocation, 15.2),
                    child: Container(
                      width: 32,
                      height: 32,
                      decoration: BoxDecoration(
                        color: PremiumColors.card.withValues(alpha: 0.94),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: PremiumColors.line),
                        boxShadow: [
                          BoxShadow(
                            color: PremiumColors.ink.withValues(alpha: 0.08),
                            blurRadius: 8,
                            offset: const Offset(0, 2),
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.my_location_rounded,
                        size: 16,
                        color: PremiumColors.forest,
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                bottom: 10,
                left: 12,
                child: Text(
                  '© OpenStreetMap contributors',
                  style: PremiumType.body(
                    8.5,
                    color: PremiumColors.muted,
                    weight: FontWeight.w500,
                  ),
                ),
              ),
              Positioned(
                bottom: 10,
                right: 12,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: PremiumColors.ink.withValues(alpha: 0.82),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    '${activeRules.length} active ${activeRules.length == 1 ? "place" : "places"}',
                    style: PremiumType.body(
                      9.5,
                      color: PremiumColors.cream,
                      weight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
  }

  // [PREMIUM] Local copy of the pulse dot so the map can use it too.
  Widget _pulseDot(Color color, {double size = 8}) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.4),
            blurRadius: 6,
            spreadRadius: 1,
          ),
        ],
      ),
    );
  }

  Color _mapRuleColor(RuleModel rule) {    switch (rule.action.type) {
      case ActionType.alarm:
        return PremiumColors.terracotta;
      case ActionType.soundProfile:
        return PremiumColors.forest;
      case ActionType.wifi:
        return PremiumColors.slate;
      case ActionType.bluetooth:
        return PremiumColors.ochre;
      case ActionType.reminder:
        return PremiumColors.forest;
    }
  }
}

// ============================================================================
// [PREMIUM] RADAR GRAPHIC
// ============================================================================
class _RadarGraphic extends StatefulWidget {
  const _RadarGraphic({
    required this.count,
    this.dark = true,
  });

  final int count;
  final bool dark;

  @override
  State<_RadarGraphic> createState() => _RadarGraphicState();
}

class _RadarGraphicState extends State<_RadarGraphic>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 7),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.of(context).disableAnimations;
    // [PREMIUM] The radar repaints every frame; keeping it on its own layer
    // prevents the surrounding dashboard from repainting with it.
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          return CustomPaint(
            painter: _RadarPainter(
              progress: reduceMotion ? 0.2 : _controller.value,
              count: widget.count,
              dark: widget.dark,
            ),
            child: const SizedBox.expand(),
          );
        },
      ),
    );
  }
}

class _RadarPainter extends CustomPainter {
  _RadarPainter({
    required this.progress,
    required this.count,
    required this.dark,
  });

  final double progress;
  final int count;
  final bool dark;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final maxRadius = math.min(size.width, size.height) * 0.46;
    final ringColor =
        (dark ? Colors.white : PremiumColors.forest).withValues(alpha: 0.10);
    final softRing =
        (dark ? Colors.white : PremiumColors.forest).withValues(alpha: 0.18);
    final accent = dark ? const Color(0xFF8FC7A8) : PremiumColors.forest;

    final ringPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = ringColor;

    for (var i = 1; i <= 4; i++) {
      canvas.drawCircle(center, maxRadius * (i / 4), ringPaint);
    }

    final crossPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = ringColor;
    canvas.drawLine(
      Offset(center.dx - maxRadius, center.dy),
      Offset(center.dx + maxRadius, center.dy),
      crossPaint,
    );
    canvas.drawLine(
      Offset(center.dx, center.dy - maxRadius),
      Offset(center.dx, center.dy + maxRadius),
      crossPaint,
    );

    // Sweep
    final sweepAngle = progress * math.pi * 2;
    final sweepRect = Rect.fromCircle(center: center, radius: maxRadius);
    // [PREMIUM] Plain arc strokes instead of a per-frame SweepGradient shader:
    // same look, far less work for the raster thread.
    final sweepPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6
      ..color = accent.withValues(alpha: 0.55);
    canvas.drawArc(sweepRect, sweepAngle - 0.9, 0.9, false, sweepPaint);

    final tailPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.4
      ..strokeCap = StrokeCap.round
      ..color = accent.withValues(alpha: 0.12);
    canvas.drawArc(sweepRect, sweepAngle - 1.5, 0.5, false, tailPaint);

    // Blips
    final blipCount = count.clamp(0, 6);
    for (var i = 0; i < blipCount; i++) {
      final angle = (i / math.max(blipCount, 1)) * math.pi * 2 + 0.5;
      final distance = maxRadius * (0.42 + (i % 3) * 0.16);
      final point = Offset(
        center.dx + math.cos(angle) * distance,
        center.dy + math.sin(angle) * distance,
      );
      canvas.drawCircle(
        point,
        3.2,
        Paint()..color = accent.withValues(alpha: 0.9),
      );
      canvas.drawCircle(
        point,
        7.5,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1
          ..color = accent.withValues(alpha: 0.25),
      );
    }

    canvas.drawCircle(center, 3, Paint()..color = accent);
    canvas.drawCircle(
      center,
      7,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..color = softRing,
    );
  }

  @override
  bool shouldRepaint(covariant _RadarPainter oldDelegate) {
    return oldDelegate.progress != progress || oldDelegate.count != count;
  }
}
