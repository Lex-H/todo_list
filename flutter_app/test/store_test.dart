import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:starwish/data/schema.dart';
import 'package:starwish/data/todo_store.dart';
import 'package:starwish/data/transfer.dart';

import 'helpers.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<TodoStore> emptyStore() async {
    final store = (await createApp()).store;
    store.deleteAll();
    return store;
  }

  List<String> titles(TodoStore store) => [
    for (final item in store.visible) item.summary,
  ];

  test('新增、完成、刪除、復原、重做', () async {
    final store = await emptyStore();
    store.add('A');
    final b = store.add('B');
    expect(titles(store), ['B', 'A']);
    store.toggle(b);
    expect(titles(store), ['A', 'B']);
    expect(store.find(b)!['percentComplete'], 100);
    store.delete(b);
    expect(titles(store), ['A']);
    store.undo();
    expect(titles(store), ['A', 'B']);
    store.undo();
    expect(titles(store), ['B', 'A']);
    store.redo();
    expect(store.find(b)!.completed, isTrue);
  });

  test('子項目跟著上層完成和刪除', () async {
    final store = await emptyStore();
    final child = store.add('子');
    final parent = store.add('上層');
    store.applyDrag(
      [parent, child],
      movedId: child,
      changeParent: true,
      newParentId: parent,
    );
    expect(store.find(child)!.parentId, parent);
    store.toggle(parent);
    expect(store.find(child)!.completed, isTrue);
    store.delete(parent);
    expect(store.todos, isEmpty);
  });

  test('新待辦放進目前的視圖或標籤', () async {
    final store = await emptyStore();
    store.switchView(TodoView.today);
    store.add('今天的事');
    store.switchView(TodoView.labels);
    store.switchLabel('工作');
    store.add('工作的事');
    expect(titles(store), ['工作的事']);
    store.switchView(TodoView.inbox);
    expect(titles(store), ['工作的事']);
    store.switchView(TodoView.today);
    expect(titles(store), ['今天的事']);
  });

  test('標題裡的 #標籤', () async {
    final store = await emptyStore();
    final parsed = store.parseTitle('買牛奶 #家庭 #新標籤 明天', ['個人']);
    expect(parsed.text, '買牛奶 明天');
    expect(parsed.categories, ['個人', '家庭']);
    expect(parsed.unknownTags, ['新標籤']);
  });

  test('重新開啟後資料還在', () async {
    final store = await emptyStore();
    store.add('保留');
    store.addLabel('旅行');
    final prefs = await SharedPreferences.getInstance();
    final saved = {for (final key in prefs.getKeys()) key: prefs.get(key)!};
    final again = (await createApp(saved: saved)).store;
    expect(titles(again), ['保留']);
    expect(again.labels, contains('旅行'));
  });

  test('換帳號時不會看到前一個帳號的待辦，換回來還在', () async {
    final auth = FakeAuth();
    final store = (await createApp(auth: auth)).store;
    auth.become('u1');
    store.deleteAll();
    store.add('u1 的待辦');
    expect(store.pending, isNotEmpty);
    auth.become(null);
    expect(store.todos, isEmpty);
    auth.become('u2');
    expect(store.todos, isEmpty);
    expect(store.pending, isEmpty);
    store.add('u2 的待辦');
    auth.become('u1');
    expect(titles(store), ['u1 的待辦']);
    expect(store.pending, isNotEmpty);
  });

  test('雲端更新時保留還沒送出的修改', () async {
    final store = await emptyStore();
    final id = store.add('原本');
    store.markSaved({
      for (final e in store.pending.entries) e.key: e.value['rev'] as String,
    });
    final cloud = {...store.find(id)!, 'description': '另一台寫的備註'};
    store.update(id, {'summary': '這台改的標題'});
    store.cloudUpdate([
      {
        ...cloud,
        'changedAt': {'all': '2020-01-01T00:00:00.000Z'},
      },
    ]);
    expect(store.find(id)!.summary, '這台改的標題');
    expect(store.find(id)!.description, '另一台寫的備註');
  });

  test('JSON 匯出再匯入', () async {
    final store = await emptyStore();
    final id = store.add('有細節');
    store.update(id, {'priority': 1, 'location': '台北'});
    final text = exportJson(store);
    store.deleteAll();
    final data = parseJson(text);
    store.replaceAll(data.todos);
    expect(store.todos.single['location'], '台北');
    expect(data.labels, store.labels);
    expect(() => parseJson('{"a":1}'), throwsFormatException);
  });

  test('iCal 匯出再匯入', () async {
    final store = await emptyStore();
    final id = store.add('開會, 重要; 很長的標題很長的標題很長的標題很長的標題很長的標題');
    store.update(id, {
      'description': '第一行\n第二行',
      'due': '2027-01-02T09:30',
      'priority': 5,
      'categories': ['工作', '家庭'],
    });
    final text = exportIcal(store.todos);
    for (final line in text.split('\r\n')) {
      expect(utf8.encode(line).length, lessThanOrEqualTo(75));
    }
    final item = parseIcal(text).single;
    expect(item.summary, store.todos.single.summary);
    expect(item.description, '第一行\n第二行');
    expect(item['due'], startsWith('2027-01-02'));
    expect(item['priority'], 5);
    expect(item.categories, ['工作', '家庭']);
  });
}
