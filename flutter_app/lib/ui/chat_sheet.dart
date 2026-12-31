import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/gemini.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> showChat(BuildContext context) async {
  app.chat.open();
  await showSheet<void>(context, (_) => const _ChatSheet());
  unawaited(app.chat.close());
}

class _ChatSheet extends StatelessWidget {
  const _ChatSheet();

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final chat = app.chat;
    final character = app.settings.character;
    return ListenableBuilder(
      listenable: chat,
      builder: (context, _) => SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.85,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 14, 18, 20),
          child: Column(
            children: [
              Row(
                spacing: 12,
                children: [
                  CharacterAvatar(character.image, size: 48),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t('和{name}聊聊', {
                            'name': character.displayName(app.i18n.lang),
                          }),
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            color: p.text,
                          ),
                        ),
                        Semantics(
                          liveRegion: true,
                          child: Text(
                            chat.status,
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 13, color: p.muted),
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: t('關閉'),
                    color: p.muted,
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(context),
                  ),
                ],
              ),
              Expanded(child: _messages(context, chat.messages)),
              const SizedBox(height: 8),
              _RecordButton(
                image: character.image,
                recording: chat.recording,
                onTap: chat.busy ? null : chat.toggleRecording,
              ),
              if (chat.canRetryVoice)
                TextButton(
                  onPressed: chat.retryVoice,
                  child: Text(t('重試語音')),
                ),
              if (chat.speaking)
                TextButton(
                  onPressed: () => chat.stopVoice(byUser: true),
                  child: Text(t('停止語音')),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _messages(BuildContext context, List<ChatMessage> messages) {
    final p = context.pal;
    if (messages.isEmpty) {
      return Center(
        child: Text(
          t('點右下方頭像開始說話，再點一次送出。'),
          textAlign: TextAlign.center,
          style: TextStyle(color: p.muted),
        ),
      );
    }
    // reverse 讓畫面永遠停在最新一則
    return ListView.builder(
      reverse: true,
      padding: const EdgeInsets.symmetric(vertical: 14),
      itemCount: messages.length,
      itemBuilder: (context, index) {
        final message = messages[messages.length - 1 - index];
        const round = Radius.circular(16);
        const tail = Radius.circular(5);
        return Align(
          alignment: message.fromUser
              ? Alignment.centerRight
              : Alignment.centerLeft,
          child: Container(
            constraints: BoxConstraints(
              maxWidth: MediaQuery.sizeOf(context).width.clamp(0, 560) * 0.8,
            ),
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 11),
            decoration: BoxDecoration(
              color: message.fromUser ? p.userBubble : p.aiBubble,
              border: message.fromUser ? null : Border.all(color: p.border),
              borderRadius: BorderRadius.only(
                topLeft: round,
                topRight: round,
                bottomLeft: message.fromUser ? round : tail,
                bottomRight: message.fromUser ? tail : round,
              ),
            ),
            child: SelectableText(
              message.text,
              style: TextStyle(fontSize: 15, height: 1.55, color: p.text),
            ),
          ),
        );
      },
    );
  }
}

class _RecordButton extends StatefulWidget {
  const _RecordButton({
    required this.image,
    required this.recording,
    required this.onTap,
  });

  final String image;
  final bool recording;
  final VoidCallback? onTap;

  @override
  State<_RecordButton> createState() => _RecordButtonState();
}

class _RecordButtonState extends State<_RecordButton>
    with SingleTickerProviderStateMixin {
  late final _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 600),
  );

  void _sync() {
    if (widget.recording && !MediaQuery.disableAnimationsOf(context)) {
      if (!_pulse.isAnimating) _pulse.repeat(reverse: true);
    } else {
      _pulse.reset();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync();
  }

  @override
  void didUpdateWidget(_RecordButton old) {
    super.didUpdateWidget(old);
    _sync();
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const red = Color(0xFFFF7272);
    final p = context.pal;
    return Semantics(
      button: true,
      label: t(widget.recording ? '停止錄音並送出' : '開始錄音'),
      child: GestureDetector(
        key: const ValueKey('record'),
        onTap: widget.onTap,
        child: Opacity(
          opacity: widget.onTap == null ? 0.55 : 1,
          child: Column(
            spacing: 10,
            children: [
              AnimatedBuilder(
                animation: _pulse,
                builder: (context, child) => DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    boxShadow: [
                      if (widget.recording)
                        BoxShadow(
                          color: red.withValues(alpha: 0.25),
                          spreadRadius: 3 + 8 * _pulse.value,
                        ),
                    ],
                  ),
                  child: child,
                ),
                child: CharacterAvatar(
                  widget.image,
                  size: 76,
                  border: 3,
                  color: widget.recording ? red : null,
                ),
              ),
              Text(
                t(widget.recording ? '錄音中，再點頭像送出' : '點擊頭像開始錄音'),
                style: TextStyle(fontSize: 13, color: p.muted),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
