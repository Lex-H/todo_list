import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/auth.dart';
import 'theme.dart';

/// 登入 / 註冊。必須登入才能使用 App。
class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _again = TextEditingController();
  bool _register = false;
  bool _busy = false;
  String _error = '';

  @override
  void dispose() {
    for (final controller in [_name, _email, _password, _again]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = '';
    });
    var message = '';
    try {
      await action(); // 成功後根畫面會自動換成清單
    } on AuthException catch (error) {
      message = error.message;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = message;
    });
  }

  String? get _problem {
    final email = _email.text.trim();
    final password = _password.text;
    if (!_register) {
      return email.isEmpty || password.isEmpty ? '請填入電子郵件與密碼' : null;
    }
    if (_name.text.trim().isEmpty) return '請填入暱稱';
    if (email.isEmpty) return '請填入電子郵件';
    if (password.length < 6) return '密碼至少需要 6 位';
    if (password != _again.text) return '兩次密碼不一致';
    return null;
  }

  void _submit() {
    if (_busy) return;
    if (_problem case final problem?) {
      setState(() => _error = problem);
      return;
    }
    final email = _email.text.trim();
    _run(
      () => _register
          ? app.auth.register(_name.text.trim(), email, _password.text)
          : app.auth.signIn(email, _password.text),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(Icons.auto_awesome, color: p.accent, size: 44),
                  const SizedBox(height: 10),
                  Text(
                    t('星願清單'),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 26,
                      fontWeight: FontWeight.w700,
                      color: p.text,
                    ),
                  ),
                  const SizedBox(height: 24),
                  Container(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
                    decoration: BoxDecoration(
                      color: p.card,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: p.border),
                    ),
                    child: AutofillGroup(child: _form(p)),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _form(Palette p) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Row(
        children: [
          _tab(p, '登入', register: false),
          _tab(p, '註冊', register: true),
        ],
      ),
      const SizedBox(height: 16),
      if (_register)
        _field('暱稱', '你的名字', _name, hints: const [AutofillHints.nickname]),
      _field(
        '電子郵件',
        'your@email.com',
        _email,
        keyboard: TextInputType.emailAddress,
        hints: const [AutofillHints.email],
      ),
      _field(
        _register ? '密碼（至少 6 位）' : '密碼',
        '••••••',
        _password,
        secret: true,
        last: !_register,
        hints: [_register ? AutofillHints.newPassword : AutofillHints.password],
      ),
      if (_register)
        _field(
          '確認密碼',
          '••••••',
          _again,
          secret: true,
          last: true,
          hints: const [AutofillHints.newPassword],
        ),
      if (_error.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Semantics(
            liveRegion: true,
            child: Text(
              t(_error),
              style: const TextStyle(fontSize: 13, color: Palette.danger),
            ),
          ),
        ),
      FilledButton(
        key: const ValueKey('auth-submit'),
        onPressed: _busy ? null : _submit,
        child: _busy
            ? SizedBox.square(
                dimension: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: p.muted,
                ),
              )
            : Text(t(_register ? '建立帳號' : '登入')),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(vertical: 14),
        child: Row(
          spacing: 10,
          children: [
            Expanded(child: Divider(color: p.border)),
            Text(t('或'), style: TextStyle(fontSize: 13, color: p.muted)),
            Expanded(child: Divider(color: p.border)),
          ],
        ),
      ),
      OutlinedButton.icon(
        style: OutlinedButton.styleFrom(
          foregroundColor: p.text,
          side: BorderSide(color: p.border),
          minimumSize: const Size(0, 44),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
        ),
        onPressed: _busy ? null : () => _run(app.auth.signInWithGoogle),
        icon: const GoogleLogo(),
        label: Text(t('用 Google 帳號繼續')),
      ),
    ],
  );

  Widget _tab(Palette p, String label, {required bool register}) {
    final active = _register == register;
    return Expanded(
      child: InkWell(
        onTap: () => setState(() {
          _register = register;
          _error = '';
        }),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 13),
          decoration: BoxDecoration(
            border: Border(
              bottom: BorderSide(
                width: active ? 2 : 1,
                color: active ? p.accent : p.border,
              ),
            ),
          ),
          child: Text(
            t(label),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: active ? p.accent : p.muted,
            ),
          ),
        ),
      ),
    );
  }

  Widget _field(
    String label,
    String hint,
    TextEditingController controller, {
    TextInputType? keyboard,
    bool secret = false,
    bool last = false,
    List<String> hints = const [],
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 8,
      children: [
        Text(
          t(label),
          style: TextStyle(fontSize: 14, color: context.pal.muted),
        ),
        TextField(
          key: ValueKey(label),
          controller: controller,
          keyboardType: keyboard,
          obscureText: secret,
          autocorrect: false,
          autofillHints: hints,
          textInputAction: last ? TextInputAction.done : TextInputAction.next,
          style: TextStyle(color: context.pal.text),
          decoration: InputDecoration(hintText: hint),
          onSubmitted: last ? (_) => _submit() : null,
        ),
      ],
    ),
  );
}

/// Google 標誌，形狀取自網頁版的 SVG
class GoogleLogo extends StatelessWidget {
  const GoogleLogo({super.key});

  @override
  Widget build(BuildContext context) =>
      const CustomPaint(size: Size.square(18), painter: _GooglePainter());
}

class _GooglePainter extends CustomPainter {
  const _GooglePainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    void fill(int color, Path path) =>
        canvas.drawPath(path, Paint()..color = Color(color));
    fill(
      0xFF4285F4,
      Path()
        ..moveTo(22.56, 12.25)
        ..relativeCubicTo(0, -.78, -.07, -1.53, -.2, -2.25)
        ..lineTo(12, 10)
        ..relativeLineTo(0, 4.26)
        ..relativeLineTo(5.92, 0)
        ..relativeCubicTo(-.26, 1.37, -1.04, 2.53, -2.21, 3.31)
        ..relativeLineTo(0, 2.77)
        ..relativeLineTo(3.57, 0)
        ..relativeCubicTo(2.08, -1.92, 3.28, -4.74, 3.28, -8.09)
        ..close(),
    );
    fill(
      0xFF34A853,
      Path()
        ..moveTo(12, 23)
        ..relativeCubicTo(2.97, 0, 5.46, -.98, 7.28, -2.66)
        ..relativeLineTo(-3.57, -2.77)
        ..relativeCubicTo(-.98, .66, -2.23, 1.06, -3.71, 1.06)
        ..relativeCubicTo(-2.86, 0, -5.29, -1.93, -6.16, -4.53)
        ..lineTo(2.18, 14.1)
        ..relativeLineTo(0, 2.84)
        ..cubicTo(3.99, 20.53, 7.7, 23, 12, 23)
        ..close(),
    );
    fill(
      0xFFFBBC05,
      Path()
        ..moveTo(5.84, 14.09)
        ..relativeCubicTo(-.22, -.66, -.35, -1.36, -.35, -2.09)
        ..relativeCubicTo(0, -.73, .13, -1.43, .35, -2.09)
        ..lineTo(5.84, 7.07)
        ..lineTo(2.18, 7.07)
        ..cubicTo(1.43, 8.55, 1, 10.22, 1, 12)
        ..relativeCubicTo(0, 1.78, .43, 3.45, 1.18, 4.93)
        ..close(),
    );
    fill(
      0xFFEA4335,
      Path()
        ..moveTo(12, 5.38)
        ..relativeCubicTo(1.62, 0, 3.06, .56, 4.21, 1.64)
        ..relativeLineTo(3.15, -3.15)
        ..cubicTo(17.45, 2.09, 14.97, 1, 12, 1)
        ..cubicTo(7.7, 1, 3.99, 3.47, 2.18, 7.07)
        ..relativeLineTo(3.66, 2.84)
        ..relativeCubicTo(.87, -2.6, 3.3, -4.53, 6.16, -4.53)
        ..close(),
    );
  }

  @override
  bool shouldRepaint(_GooglePainter oldDelegate) => false;
}
