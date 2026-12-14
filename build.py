#!/usr/bin/env python3
"""Собирает index.html из source/course.md.  Запуск: python3 build.py
Зависимости: pip install markdown-it-py beautifulsoup4"""
import re, json, html, pathlib
from markdown_it import MarkdownIt
from bs4 import BeautifulSoup

ROOT = pathlib.Path(__file__).parent
md = MarkdownIt('commonmark').enable('table')

def clean(text):
    """Убирает только артефакты экранирования; сам source/course.md не меняется."""
    out = []
    for line in text.split('\n'):
        if line.startswith('> \\\\'):            # служебная пометка в начале курса
            line = '> ' + re.sub(r'\s*(?:\\+\*?)+\s*', ' ', line[2:]).strip()
        line = re.sub(r'`(?:\\+\*):(?:\\+\*)`', '`*:*`', line)   # IAM-шаблон *:*
        if line.strip() == '\\---':              # разделитель модулей
            line = ''
        out.append(line)
    return '\n'.join(out)

def split(lines, level):
    mark = '#' * level + ' '
    head, parts = [], []
    for l in lines:
        if l.startswith(mark): parts.append([l, []])
        elif parts: parts[-1][1].append(l)
        else: head.append(l)
    return head, parts

def soup(lines):
    return BeautifulSoup(md.render('\n'.join(lines)), 'html.parser')

EXTRA = json.loads((ROOT / 'source/explanations.json').read_text(encoding='utf-8'))

def tag(s, name, cls=None, **attrs):
    t = s.new_tag(name)
    if cls: t['class'] = cls
    for k, v in attrs.items(): t[k.replace('_', '-')] = v
    return t

def following(h):
    """Элементы после заголовка h до следующего h3."""
    out, n = [], h.next_sibling
    while n is not None and getattr(n, 'name', None) != 'h3':
        out.append(n); n = n.next_sibling
    return out

def decorate(s, key):
    # требования, выводы, правила
    for p in s.find_all(['p', 'li']):
        if p.find_parent('blockquote') or not p.contents: continue
        f = p.contents[0]
        if getattr(f, 'name', None) not in ('strong', 'em'): continue
        t = f.get_text()
        kind = ('req' if t.startswith('Требовани') else 'concl' if t.startswith('Вывод')
                else 'lesson' if t.startswith('Урок') else 'rule' if t.startswith(('Правило', 'Главный сигнал', 'Принцип')) else None)
        if kind: p['class'] = 'call ' + kind
    # таблицы
    for t in s.find_all('table'):
        heads = [th.get_text(strip=True) for th in t.find_all('th')]
        for tr in t.find_all('tr'):
            for i, td in enumerate(tr.find_all('td')):
                td['data-label'] = heads[i] if i < len(heads) else ''
        cls = 'tw'
        if 'Делай' in heads: cls += ' memo memo3' if len(heads) == 3 else ' memo'
        w = tag(s, 'div', cls); t.wrap(w)
    # памятки списками
    for p in s.find_all('p'):
        if p.get_text(strip=True) == 'Делай:':
            ul = p.find_next_sibling('ul'); p2 = ul.find_next_sibling('p'); ul2 = p2.find_next_sibling('ul')
            box = tag(s, 'div', 'memo-cols'); a = tag(s, 'div', 'do'); b = tag(s, 'div', 'dont')
            p.insert_before(box); box.append(a); box.append(b)
            a.append(p); a.append(ul); b.append(p2); b.append(ul2)
    # блоки под h3
    n_sit = n_q = 0
    for h in s.find_all('h3'):
        title = h.get_text(strip=True)
        body = following(h)
        if title.startswith('Кейс'): box = tag(s, 'article', 'case')
        elif title.startswith('Ситуация'):
            n_sit += 1; box = tag(s, 'article', 'sit')
        elif title.startswith('Вопрос'):
            n_q += 1; box = tag(s, 'article', 'quiz', data_q=f'{key}.{n_q}')
        else: box = tag(s, 'aside', 'aside')
        h.insert_before(box); box.append(h)
        for n in body: box.append(n)
        if 'sit' in box['class']:
            start = next(p for p in box.find_all('p') if p.get_text().startswith('Как поступить'))
            ans = tag(s, 'div', 'answer'); start.insert_before(ans)
            node = ans.next_sibling
            while node is not None:
                nxt = node.next_sibling; ans.append(node); node = nxt
        if 'quiz' in box['class']: quiz(s, box)

def quiz(s, box):
    qid = box['data-q']
    ul = box.find('ul'); ul['class'] = 'opts'
    right = why = None
    for p in box.find_all('p'):
        t = p.get_text()
        if t.startswith('Правильный ответ'):
            right = t.split(':')[1].strip(); p['class'] = 'right'
        elif t.startswith('Почему'):
            p['class'] = 'why'; why = p
        elif t.startswith('Вопрос'): p['class'] = 'ask'
    ex = EXTRA[qid]
    letters = []
    for li in ul.find_all('li'):
        letter = li.get_text().strip()[0]; letters.append(letter)
        li['data-k'] = letter
        if letter == right: li['data-right'] = '1'
        else: li['data-fb'] = ex[letter]       # KeyError = нет пояснения
    assert right in letters, (qid, right, letters)
    if why is None: box['data-fb'] = ex['why']
    rp = box.find('p', class_='right')
    res = tag(s, 'div', 'result'); rp.insert_before(res); res.append(rp)
    if why: res.append(why)

WIDGETS = {
    ('m1', 'Триада CIA'): 'cia', ('m1', 'Угроза, уязвимость, риск'): 'risk', ('m1', 'Защита в глубину'): 'layers',
    ('m2', 'Классификация данных'): 'classify', ('m2', 'Показ и копирование PAN'): 'pan', ('m2', 'Что можно и нельзя хранить'): 'storage',
    ('m3', 'Как создать хороший пароль'): 'phrase', ('m3', '«MFA fatigue»: усталость от подтверждений'): 'mfa',
    ('m4', 'Как проверить сообщение'): 'mail', ('m5', 'Кейсы'): 'arup', ('m5', 'Процедура проверки (правило двух каналов)'): 'channels',
    ('m7', 'BYOD: личные устройства'): 'byod', ('m8', 'Секреты'): 'leak', ('m9', 'Кейсы'): 'aisort',
    ('m10', 'Что делать при подозрении (первые действия)'): 'isolate', ('m11', 'Утечка персональных данных: 72 часа'): 'clock',
    ('m12', 'Что считать инцидентом'): 'report', ('m14', 'Как проверять: независимый канал + два человека + пауза'): 'flags',
    ('m16', 'Что не стоит раскрывать'): 'photo',
}

def build():
    text = clean((ROOT / 'source/course.md').read_text(encoding='utf-8'))
    _, h1s = split(text.split('\n'), 1)
    course_title = h1s[0][0][2:]
    screens, modules, used = [], [], set()

    def screen(sid, mod, title, kind, inner, widget=None):
        w = f'<div class="widget" data-w="{widget}" data-extra></div>' if widget else ''
        screens.append(f'<section class="screen {kind}" id="{sid}" data-mod="{mod}" data-title="{html.escape(title)}">{inner}{w}</section>')

    screen('start', 'start', 'Начало', 'title', str(soup([h1s[0][0]] + h1s[0][1])))

    for head, lines in h1s[1:]:
        name = head[2:]
        m = re.match(r'Модуль (\d+)\.\s*(.*)', name)
        if name.startswith('Часть II'):
            screen('part2', 'part2', name, 'divider', str(soup([head])))
            continue
        mid = f'm{m.group(1)}' if m else ('memo' if name.startswith('Памятка') else 'gloss')
        short = m.group(2) if m else name
        pre, h2s = split(lines, 2)
        info = {'id': mid, 'n': int(m.group(1)) if m else None, 'title': short, 'lessons': []}
        modules.append(info)
        if not h2s:
            s = soup([head] + lines); decorate(s, mid)
            screen(mid, mid, short, 'lesson single', str(s))
            info['lessons'].append({'id': mid, 'title': short})
            continue
        s = soup([head] + pre); decorate(s, mid)
        screen(mid, mid, short, 'cover', str(s))
        info['lessons'].append({'id': mid, 'title': 'Обзор модуля'})
        for i, (h2, body) in enumerate(h2s, 1):
            title = h2[3:].replace('**', '')
            s = soup([h2] + body); decorate(s, mid)
            w = WIDGETS.get((mid, title)); used.add((mid, title))
            sid = f'{mid}-{i}'
            screen(sid, mid, title, 'lesson', str(s), w)
            info['lessons'].append({'id': sid, 'title': title})
        screen(f'{mid}-sum', mid, 'Итоги модуля', 'summary', f'<div data-extra data-summary="{mid}"></div>')
        info['lessons'].append({'id': f'{mid}-sum', 'title': 'Итоги модуля'})

    missing = set(WIDGETS) - used
    assert not missing, f'нет урока для схемы: {missing}'
    tpl = (ROOT / 'tools/template.html').read_text(encoding='utf-8')
    page = (tpl.replace('{{TITLE}}', html.escape(course_title))
               .replace('{{SCREENS}}', '\n'.join(screens))
               .replace('{{DATA}}', json.dumps(modules, ensure_ascii=False).replace('</', '<\\/')))
    (ROOT / 'index.html').write_text(page, encoding='utf-8')
    (ROOT / '.nojekyll').write_text('')
    print(f'index.html: {len(screens)} экранов, {len(modules)} разделов')

if __name__ == '__main__':
    build()
