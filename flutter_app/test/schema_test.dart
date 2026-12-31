import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:starwish/data/schema.dart';

/// 期望值由網頁版 data.js 算出（tool/schema_cases.js），確保兩邊的合併結果一致
void main() {
  final cases = jsonDecode(
    File('test/fixtures/schema_cases.json').readAsStringSync(),
  ) as Map<String, dynamic>;
  List<Map<String, dynamic>> maps(Object? list) =>
      (list as List).cast<Map<String, dynamic>>();

  test('資料升級和網頁版相同', () {
    for (final item in maps(cases['migrations'])) {
      expect(Schema.stable(Schema.migrate(item['in'])), item['out']);
    }
  });

  test('文件 id 編碼和網頁版相同', () {
    for (final pair in cases['docIds'] as List) {
      expect(Schema.docId(pair[0]), pair[1]);
    }
  });

  test('排序值和網頁版相同', () {
    for (final item in maps(cases['orderCases'])) {
      final result = Schema.assignOrder(maps(item['in']));
      expect([for (final todo in result) todo['order']], item['out']);
    }
    for (final item in maps(cases['sortCases'])) {
      final result = Schema.sortByOrder(maps(item['in']));
      expect([for (final todo in result) todo['id']], item['out']);
    }
  });

  test('合併雲端與本機修改的結果和網頁版相同', () {
    for (final item in maps(cases['applyCases'])) {
      final pending = <String, Map<String, dynamic>>{
        for (final entry in (item['pending'] as Map).entries)
          entry.key as String: Map<String, dynamic>.from(entry.value as Map),
      };
      final merged = Schema.applyPending(
        maps(item['cloud']),
        maps(item['local']),
        pending,
      );
      expect(Schema.stable(merged), item['out']);
      expect(Schema.stable(pending), item['pendingOut']);
    }
  });
}
