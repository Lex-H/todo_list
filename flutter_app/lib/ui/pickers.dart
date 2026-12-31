import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../core/i18n.dart';
import '../services/characters.dart';
import '../services/settings.dart';
import 'theme.dart';
import 'widgets.dart';

/// 選角色、選外觀、選語言：設定頁和第一次使用的引導共用

class CharacterPicker extends StatelessWidget {
  const CharacterPicker({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app.settings,
    builder: (context, _) => Wrap(
      spacing: 12,
      children: [
        for (final character in Character.all)
          Semantics(
            button: true,
            label: character.displayName(app.i18n.lang),
            selected: character == app.settings.character,
            child: GestureDetector(
              onTap: () => app.settings.character = character,
              child: CharacterAvatar(
                character.image,
                size: 62,
                border: 3,
                color: character == app.settings.character
                    ? context.pal.accent
                    : Colors.transparent,
              ),
            ),
          ),
      ],
    ),
  );
}

const _themeNames = {
  AppTheme.dark: '黑夜',
  AppTheme.light: '白天',
  AppTheme.healing: '療愈風',
};

class ThemePicker extends StatelessWidget {
  const ThemePicker({super.key});

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Wrap(
      spacing: 10,
      children: [
        for (final theme in AppTheme.values)
          Semantics(
            button: true,
            selected: theme == app.settings.theme,
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => app.settings.theme = theme,
              child: Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    width: 3,
                    color: theme == app.settings.theme
                        ? p.accent
                        : Colors.transparent,
                  ),
                ),
                child: Column(
                  spacing: 8,
                  children: [
                    Container(
                      width: 72,
                      height: 50,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: const Color(0x33000000)),
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          stops: const [0.5, 0.5],
                          colors: [
                            Palette.of(theme).background,
                            Palette.of(theme).card,
                          ],
                        ),
                      ),
                    ),
                    Text(
                      t(_themeNames[theme]!),
                      style: TextStyle(fontSize: 13, color: p.text),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class LanguageGrid extends StatelessWidget {
  const LanguageGrid({super.key});

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final entry in I18n.langs.entries)
          ChoiceTile(
            entry.value,
            selected: entry.key == app.i18n.lang,
            color: p.text,
            onTap: () => app.setLang(entry.key),
          ),
      ],
    );
  }
}

/// 一排兩個的選項
class ChoiceTile extends StatelessWidget {
  const ChoiceTile(
    this.label, {
    super.key,
    required this.selected,
    required this.onTap,
    this.color,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return FractionallySizedBox(
      widthFactor: 0.485,
      child: Semantics(
        button: true,
        selected: selected,
        child: Material(
          color: selected
              ? p.accent.withValues(alpha: 0.15)
              : Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
            side: BorderSide(color: selected ? p.accent : p.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
              child: Text(
                label,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 15,
                  color: p.text,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w400,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
