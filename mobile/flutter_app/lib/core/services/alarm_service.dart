import 'dart:async';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:vibration/vibration.dart';

class AlarmService {
  static final AlarmService instance = AlarmService._init();
  static const String _alarmAsset = 'sounds/geobuzz_alarm.wav';
  static const double _startVolume = 0.15;
  static const double _maxVolume = 1.0;
  static const int _maxVolumeRampMs = 8000;

  final AudioPlayer _audioPlayer = AudioPlayer();
  Timer? _stopTimer;
  Timer? _volumeTimer;
  final ValueNotifier<bool> isAlarmActive = ValueNotifier<bool>(false);
  final ValueNotifier<String?> activeAlarmRuleName = ValueNotifier<String?>(null);

  AlarmService._init();

  Future<void> triggerAlarm({
    required String ruleName,
    int durationSeconds = 15,
    bool enableVibration = true,
  }) async {
    // Stop any currently running alarm
    await stopAlarm();

    isAlarmActive.value = true;
    activeAlarmRuleName.value = ruleName;

    // Start Vibration Pattern if on mobile
    if (!kIsWeb && enableVibration) {
      try {
        final hasVibrator = await Vibration.hasVibrator();
        if (hasVibrator == true) {
          Vibration.vibrate(
            pattern: [500, 500, 500, 500, 500, 500],
            repeat: 0,
          );
        }
      } catch (_) {}
    }

    // Play the bundled, original ringtone with a gentle volume fade-in.
    try {
      await _audioPlayer.setReleaseMode(ReleaseMode.loop);
      await _audioPlayer.play(
        AssetSource(_alarmAsset),
        volume: _startVolume,
      );
      _startVolumeRamp(durationSeconds);
    } catch (e) {
      debugPrint('Audio playback error: $e');
    }

    // Auto-stop after duration
    _stopTimer?.cancel();
    _stopTimer = Timer(Duration(seconds: durationSeconds), () {
      stopAlarm();
    });
  }

  void _startVolumeRamp(int durationSeconds) {
    _volumeTimer?.cancel();
    final int totalMs = durationSeconds.clamp(1, 300).toInt() * 1000;
    final int rampMs = totalMs < _maxVolumeRampMs ? totalMs : _maxVolumeRampMs;
    const int steps = 40;
    final int stepMs = (rampMs / steps).ceil().clamp(1, 500).toInt();
    var elapsed = 0;
    _volumeTimer = Timer.periodic(Duration(milliseconds: stepMs), (timer) {
      elapsed += stepMs;
      final progress = (elapsed / rampMs).clamp(0.0, 1.0).toDouble();
      final volume = _startVolume + (_maxVolume - _startVolume) * progress;
      unawaited(_applyVolume(volume));
      if (progress >= 1.0) timer.cancel();
    });
  }

  Future<void> _applyVolume(double volume) async {
    try {
      await _audioPlayer.setVolume(volume);
    } catch (_) {}
  }

  Future<void> stopAlarm() async {
    _stopTimer?.cancel();
    _stopTimer = null;
    _volumeTimer?.cancel();
    _volumeTimer = null;
    isAlarmActive.value = false;
    activeAlarmRuleName.value = null;

    try {
      await _audioPlayer.stop();
    } catch (_) {}

    if (!kIsWeb) {
      try {
        await Vibration.cancel();
      } catch (_) {}
    }
  }
}
