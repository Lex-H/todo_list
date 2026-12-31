import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';

import 'settings.dart';

enum Sfx { complete, uncheck, add, delete, nav, open, close, save, undo, redo }

/// 按鍵音效與背景音樂。音檔由 tool/render_audio.js 從網頁版的合成程式算出來。
class Sound {
  Sound(this._settings, {this.enabled = true}) {
    if (enabled) _settings.addListener(update);
  }

  /// 不搶音訊焦點：音效才不會打斷背景音樂，也不會停掉使用者正在聽的其他音樂
  static final _context = AudioContext(
    android: const AudioContextAndroid(audioFocus: AndroidAudioFocus.none),
  );

  final Settings _settings;
  final bool enabled;
  final Map<Sfx, Future<AudioPool>> _pools = {};

  AudioPlayer? _music;
  String? _playing;
  bool _signedIn = false;
  bool _foreground = true;
  bool _chatting = false;
  bool _ringing = false;
  AudioPlayer? _ringer;
  Future<void> _queue = Future.value();

  void play(Sfx sfx) {
    if (enabled) unawaited(_play(sfx));
  }

  Future<void> _play(Sfx sfx) async {
    try {
      final pool = await (_pools[sfx] ??= AudioPool.create(
        source: AssetSource('audio/sfx_${sfx.name}.wav'),
        maxPlayers: 2,
        audioContext: _context,
      ));
      await pool.start();
    } catch (error) {
      debugPrint('[sound] 音效無法播放：$error');
    }
  }

  /// 重複播放鬧鐘音樂；null 為停止
  void ring(String? ringtone) {
    if (!enabled) return;
    unawaited(() async {
      try {
        final player = _ringer ??= AudioPlayer();
        await player.stop();
        if (ringtone == null) return;
        await player.setReleaseMode(ReleaseMode.loop);
        await player.play(AssetSource('audio/$ringtone.ogg'), volume: 1);
      } catch (error) {
        debugPrint('[sound] 鬧鐘音樂無法播放：$error');
      }
    }());
  }

  /// 登入畫面、App 在背景、語音對話或鬧鐘響時不播放音樂
  void setState({
    bool? signedIn,
    bool? foreground,
    bool? chatting,
    bool? ringing,
  }) {
    _signedIn = signedIn ?? _signedIn;
    _foreground = foreground ?? _foreground;
    _chatting = chatting ?? _chatting;
    _ringing = ringing ?? _ringing;
    update();
  }

  void update() {
    if (!enabled) return;
    // 依序執行，快速切換時最後一次的設定才會生效
    _queue = _queue.then((_) => _apply()).catchError((Object error) {
      debugPrint('[sound] 背景音樂無法播放：$error');
    });
  }

  Future<void> _apply() async {
    final track = _settings.track;
    if (track == 'off' || !_signedIn || !_foreground || _chatting || _ringing) {
      await _music?.pause();
      return;
    }
    final volume = _settings.volume / 100;
    var player = _music;
    if (player == null) {
      player = _music = AudioPlayer();
      await player.setAudioContext(_context);
      await player.setReleaseMode(ReleaseMode.loop);
    }
    await player.setVolume(volume * volume);
    if (_playing != track) {
      await player.stop();
      await player.play(AssetSource('audio/bgm_$track.ogg'));
      _playing = track;
    } else if (player.state != PlayerState.playing) {
      await player.resume();
    }
  }
}
