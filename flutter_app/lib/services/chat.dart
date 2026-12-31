import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:record/record.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/i18n.dart';
import '../data/todo_store.dart';
import 'gemini.dart';
import 'sound.dart';

/// 錄音來源；測試時可以換成假的
abstract class VoiceRecorder {
  Future<bool> requestPermission();
  Future<void> start();

  /// 停止並回傳 WAV；沒有錄到聲音時回傳 null
  Future<Uint8List?> stop();
}

class MicRecorder implements VoiceRecorder {
  static const _sampleRate = 16000;

  final _recorder = AudioRecorder();
  final _pcm = BytesBuilder();
  StreamSubscription<Uint8List>? _subscription;
  Completer<void>? _finished;

  @override
  Future<bool> requestPermission() => _recorder.hasPermission();

  @override
  Future<void> start() async {
    _pcm.clear();
    final finished = _finished = Completer<void>();
    final stream = await _recorder.startStream(
      const RecordConfig(
        encoder: AudioEncoder.pcm16bits,
        sampleRate: _sampleRate,
        numChannels: 1,
      ),
    );
    _subscription = stream.listen(
      _pcm.add,
      onDone: () {
        if (!finished.isCompleted) finished.complete();
      },
    );
  }

  @override
  Future<Uint8List?> stop() async {
    await _recorder.stop();
    // 最後一小段聲音可能還在路上
    await _finished?.future.timeout(
      const Duration(milliseconds: 500),
      onTimeout: () {},
    );
    await _subscription?.cancel();
    _subscription = null;
    if (_pcm.isEmpty) return null;
    return wavFromPcm(_pcm.takeBytes(), sampleRate: _sampleRate);
  }
}

/// 語音對話：錄音 → Gemini → 執行待辦指令 → 顯示並唸出回覆
class Chat extends ChangeNotifier {
  Chat(
    this._prefs,
    this._i18n,
    this._store,
    this._gemini,
    this._sound, {
    VoiceRecorder? recorder,
  }) : _recorderOverride = recorder {
    _load();
  }

  static const _historyKey = 'starwish_chat_history';
  static const _historyDays = Duration(days: 3);

  /// geminiProxy 一次最多收 12 MiB，4 分鐘的錄音約 10 MB
  static const _maxRecording = Duration(minutes: 4);

  final SharedPreferences _prefs;
  final I18n _i18n;
  final TodoStore _store;
  final Gemini _gemini;
  final Sound _sound;
  final VoiceRecorder? _recorderOverride;
  late final VoiceRecorder _recorder = _recorderOverride ?? MicRecorder();
  late final AudioPlayer _player = AudioPlayer();
  StreamSubscription<void>? _playerEvents;

  List<ChatMessage> messages = [];
  String status = '';
  bool recording = false;
  bool busy = false;
  bool speaking = false;
  bool canRetryVoice = false;

  bool _starting = false;
  String _lastReply = '';
  int _generation = 0; // 關閉對話時加一，讓還沒完成的語音不再播放
  Timer? _limit;

  String _t(String key, [Map<String, Object?>? params]) => _i18n.t(key, params);

  void _load() {
    try {
      final saved = jsonDecode(_prefs.getString(_historyKey) ?? '[]') as List;
      messages = [
        for (final item in saved)
          if (item case {
            'kind': 'user' || 'assistant',
            'text': final String text,
            'timestamp': final int timestamp,
          })
            (
              fromUser: item['kind'] == 'user',
              text: text,
              timestamp: timestamp,
            ),
      ];
    } catch (_) {
      messages = [];
    }
    _dropOld();
  }

  void _dropOld() {
    final cutoff = DateTime.now().subtract(_historyDays).millisecondsSinceEpoch;
    messages = [
      for (final message in messages)
        if (message.timestamp >= cutoff) message,
    ];
  }

  void _addMessage(String text, {required bool fromUser}) {
    messages = [
      ...messages,
      (
        fromUser: fromUser,
        text: text,
        timestamp: DateTime.now().millisecondsSinceEpoch,
      ),
    ];
    _dropOld();
    _prefs.setString(
      _historyKey,
      jsonEncode([
        for (final message in messages)
          {
            'kind': message.fromUser ? 'user' : 'assistant',
            'text': message.text,
            'timestamp': message.timestamp,
          },
      ]),
    );
    notifyListeners();
  }

  void clearHistory() {
    messages = [];
    _prefs.remove(_historyKey);
    notifyListeners();
  }

  void _setStatus(String text) {
    status = text;
    notifyListeners();
  }

  /// 打開對話視窗：直接開始錄音
  void open() {
    _sound.setState(chatting: true);
    status = _t('點擊下方按鈕開始錄音');
    unawaited(startRecording());
  }

  Future<void> close() async {
    _generation++;
    canRetryVoice = false;
    _limit?.cancel();
    if (recording) {
      recording = false;
      await _recorder.stop();
    }
    await stopVoice();
    status = '';
    _sound.setState(chatting: false);
  }

  Future<void> toggleRecording() =>
      recording ? stopRecording() : startRecording();

  Future<void> startRecording() async {
    if (busy || recording || _starting) return;
    final generation = _generation;
    _starting = true;
    try {
      await stopVoice();
      if (!await _recorder.requestPermission()) {
        _setStatus(_t('需要允許麥克風權限才能錄音。'));
        return;
      }
      if (generation != _generation) return;
      await _recorder.start();
      if (generation != _generation) {
        await _recorder.stop();
        return;
      }
      recording = true;
      _limit = Timer(_maxRecording, () => unawaited(stopRecording()));
      _setStatus(_t('正在錄音，再點一次即可送出。'));
    } catch (error) {
      _setStatus(_t('無法開始錄音：{msg}', {'msg': error}));
    } finally {
      _starting = false;
    }
  }

  Future<void> stopRecording() async {
    if (!recording) return;
    _limit?.cancel();
    recording = false;
    notifyListeners();
    final wav = await _recorder.stop();
    if (wav == null) {
      _setStatus(_t('點擊下方按鈕開始錄音'));
      return;
    }
    await _submit(wav);
  }

  Future<void> _submit(Uint8List wav) async {
    if (busy) return;
    final generation = _generation;
    final owner = _store.owner;
    busy = true;
    canRetryVoice = false;
    _setStatus(_t('正在聆聽並思考…'));
    try {
      _dropOld();
      final command = await _gemini.ask(wav, messages, _store.todos);
      if (_store.owner != owner) return; // 等待期間換了帳號
      _addMessage(command.transcript, fromUser: true);
      final reply = applyVoiceCommand(
        command,
        _store,
        _i18n,
        defaultReminder: _gemini.defaultReminder,
      );
      _lastReply = reply;
      _addMessage(reply, fromUser: false);
      if (generation == _generation) {
        _setStatus(_t('文字回覆已送達。'));
        unawaited(speak(reply));
      }
    } catch (error) {
      if (_store.owner != owner) return;
      _addMessage(_t('發生問題：{msg}', {'msg': error}), fromUser: false);
      if (generation == _generation) status = '$error';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  Future<void> retryVoice() => speak(_lastReply);

  Future<void> speak(String text) async {
    if (text.isEmpty) return;
    final generation = _generation;
    await stopVoice();
    canRetryVoice = false;
    _setStatus(_t('正在準備語音…'));
    try {
      final wav = await _gemini.speak(text);
      if (generation != _generation || recording || busy) return;
      _playerEvents ??= _player.onPlayerComplete.listen((_) {
        speaking = false;
        _setStatus(_t('語音播放完成。'));
      });
      await _player.play(BytesSource(wav, mimeType: 'audio/wav'));
      if (generation != _generation) {
        await _player.stop();
        return;
      }
      speaking = true;
      _setStatus(_t('正在播放語音…'));
    } catch (error) {
      if (generation != _generation) return;
      canRetryVoice = true;
      _setStatus(_t('文字已保留；語音生成失敗：{msg}', {'msg': error}));
    }
  }

  Future<void> stopVoice({bool byUser = false}) async {
    if (!speaking) return;
    speaking = false;
    await _player.stop();
    if (byUser) _setStatus(_t('已停止語音播放。'));
  }
}
