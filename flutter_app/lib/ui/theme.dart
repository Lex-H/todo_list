import 'package:material_ui/material_ui.dart';

import '../services/settings.dart';

/// 三種外觀的配色，數值取自網頁版 styles.css
class Palette extends ThemeExtension<Palette> {
  const Palette({
    required this.brightness,
    required this.background,
    required this.sidebar,
    required this.card,
    required this.nav,
    required this.text,
    required this.muted,
    required this.accent,
    required this.border,
    required this.hover,
    required this.input,
    required this.userBubble,
    required this.aiBubble,
    required this.barrier,
    required this.tag,
  });

  final Brightness brightness;
  final Color background, sidebar, card, nav, text, muted, accent, border;
  final Color hover, input, userBubble, aiBubble, barrier, tag;

  static const onAccent = Color(0xFF17120A);
  static const danger = Color(0xFFE06060);

  static const dark = Palette(
    brightness: Brightness.dark,
    background: Color(0xFF11121A),
    sidebar: Color(0xFF191A27),
    card: Color(0xFF1E2030),
    nav: Color(0xFF1E2030),
    text: Color(0xFFF0F0F0),
    muted: Color(0xFFA0A0A0),
    accent: Color(0xFFDFB36B),
    border: Color(0xFF555970),
    hover: Color(0xFF292B3E),
    input: Color(0xFF151621),
    userBubble: Color(0xFF37394B),
    aiBubble: Color(0xFF252738),
    barrier: Color(0xCC090A10),
    tag: Color(0xFFDFB36B),
  );

  static const light = Palette(
    brightness: Brightness.light,
    background: Color(0xFFF4F4F8),
    sidebar: Color(0xFFEBEBF2),
    card: Color(0xFFFFFFFF),
    nav: Color(0xFFEBEBF2),
    text: Color(0xFF1A1A2E),
    muted: Color(0xFF66668A),
    accent: Color(0xFFC8903A),
    border: Color(0xFFD2D2E0),
    hover: Color(0xFFE4E4EF),
    input: Color(0xFFEBEBF2),
    userBubble: Color(0xFFD9D9F0),
    aiBubble: Color(0xFFFFFFFF),
    barrier: Color(0x8A303050),
    tag: Color(0xFFC8903A),
  );

  static const healing = Palette(
    brightness: Brightness.light,
    background: Color(0xFFFAF5F0),
    sidebar: Color(0xFFF3EAE4),
    card: Color(0xFFFFF8F6),
    nav: Color(0xFFF3EAE4),
    text: Color(0xFF3D2C2C),
    muted: Color(0xFF9B7B7B),
    accent: Color(0xFFD98A9C),
    border: Color(0xFFE8D5CD),
    hover: Color(0xFFF3EAE4),
    input: Color(0xFFF3EAE4),
    userBubble: Color(0xFFF0D8E0),
    aiBubble: Color(0xFFFFF8F6),
    barrier: Color(0x663D1F1F),
    tag: Color(0xFF9BB7C9),
  );

  static Palette of(AppTheme theme) => switch (theme) {
    AppTheme.dark => dark,
    AppTheme.light => light,
    AppTheme.healing => healing,
  };

  @override
  Palette copyWith() => this;

  @override
  Palette lerp(Palette? other, double t) => t < 0.5 ? this : other ?? this;
}

/// 換語言時讓主題變得不同，所有用到 [PaletteContext.pal] 的畫面就會跟著重畫
class LanguageTag extends ThemeExtension<LanguageTag> {
  const LanguageTag(this.lang);
  final String lang;

  @override
  LanguageTag copyWith() => this;
  @override
  LanguageTag lerp(LanguageTag? other, double t) => other ?? this;
  @override
  bool operator ==(Object other) => other is LanguageTag && other.lang == lang;
  @override
  int get hashCode => lang.hashCode;
}

extension PaletteContext on BuildContext {
  Palette get pal => Theme.of(this).extension<Palette>()!;
}

ThemeData buildTheme(Palette p, String lang) {
  final scheme =
      ColorScheme.fromSeed(
        seedColor: p.accent,
        brightness: p.brightness,
      ).copyWith(
        primary: p.accent,
        onPrimary: Palette.onAccent,
        surface: p.card,
        onSurface: p.text,
        outline: p.border,
      );
  OutlineInputBorder border(Color color) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(10),
    borderSide: BorderSide(color: color),
  );
  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: p.background,
    extensions: [p, LanguageTag(lang)],
    splashColor: p.accent.withValues(alpha: 0.18),
    highlightColor: p.accent.withValues(alpha: 0.06),
    textSelectionTheme: TextSelectionThemeData(
      cursorColor: p.accent,
      selectionColor: p.accent.withValues(alpha: 0.35),
      selectionHandleColor: p.accent,
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: p.input,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      hintStyle: TextStyle(color: p.muted.withValues(alpha: 0.7)),
      enabledBorder: border(p.border),
      disabledBorder: border(p.border),
      focusedBorder: border(p.accent),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: p.accent,
        foregroundColor: Palette.onAccent,
        minimumSize: const Size(0, 42),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
      ),
    ),
    sliderTheme: SliderThemeData(
      activeTrackColor: p.accent,
      thumbColor: p.accent,
      inactiveTrackColor: p.border,
    ),
    checkboxTheme: CheckboxThemeData(
      side: BorderSide(color: p.muted, width: 2),
      checkColor: const WidgetStatePropertyAll(Palette.onAccent),
    ),
    dialogTheme: DialogThemeData(backgroundColor: p.card),
    popupMenuTheme: PopupMenuThemeData(color: p.card),
  );
}
