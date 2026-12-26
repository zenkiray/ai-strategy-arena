const CodeEditor = (() => {
  const keywords = new Set(['if', 'else', 'let', 'const', 'var', 'function', 'return', 'while', 'for', 'of', 'break', 'continue', 'null', 'true', 'false']);
  const constants = new Set([...Commander.constants,'context','events','memory','history','results','battlefield','economy','intel','action']);
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const token = /\/\/[^\r\n]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_$][\w$]*|[&<>"']/g;

  function highlight(rawText) {
    return rawText.replace(token, (text, offset) => {
      let kind;
      if (text.startsWith('//')) kind = 'cmt';
      else if (/^[.\d]/.test(text)) kind = 'num';
      else if (keywords.has(text)) kind = 'key';
      else if (constants.has(text)) kind = 'const';
      else if (/^[a-zA-Z_$]/.test(text) && /^\s*\(/.test(rawText.slice(offset + text.length))) kind = 'fn';
      const html = text.replace(/[&<>"']/g, char => entities[char]);
      return kind ? '<span class="tok-' + kind + '">' + html + '</span>' : html;
    });
  }

  function installStyle() {
    if (document.getElementById('ca-editor-style')) return;
    const style = document.createElement('style');
    style.id = 'ca-editor-style';
    style.textContent = `
      .ca-editor { display:flex; width:100%; height:100%; overflow:hidden; text-align:left;
        font:400 14px/24px Menlo,Consolas,monospace; letter-spacing:normal; }
      .ca-editor .ca-numbers { flex:0 0 48px; padding:12px 0; color:#667f91; user-select:none;
        text-align:right; border-right:1px solid #89adc222; align-self:flex-start; }
      .ca-editor .ca-numbers span { display:block; padding-right:12px; font-size:12px; line-height:24px; }
      .ca-editor .ca-numbers .ca-active { color:var(--team,#36e5ed); }
      .ca-editor .ca-numbers .ca-error { color:#ff837e; background:#ff6c662a; box-shadow:inset 2px 0 #ff837e; }
      .ca-editor .ca-source { flex:1; min-width:0; position:relative; overflow:hidden; }
      .ca-editor pre,.ca-editor textarea { position:absolute; inset:0; box-sizing:border-box;
        margin:0; padding:12px 14px; background:transparent; white-space:pre; word-break:normal;
        overflow-wrap:normal; tab-size:2; border:0; font:inherit; letter-spacing:inherit;
        font-variant-ligatures:none; font-kerning:none; text-align:left; }
      .ca-editor pre { color:inherit; pointer-events:none; user-select:none; width:max-content; height:max-content; }
      .ca-editor textarea { width:100%; height:100%; resize:none; overflow:auto; outline:0; color:transparent;
        caret-color:var(--team,#36e5ed); -webkit-text-fill-color:transparent; }
      .ca-editor textarea::selection { background:#589dd54d; color:transparent; }
      .ca-editor .ca-ime pre { visibility:hidden; }
      .ca-editor .ca-ime textarea { color:inherit; -webkit-text-fill-color:currentColor; }
    `;
    document.head.append(style);
  }

  function mount(container, onChange = () => {}) {
    installStyle();
    container.innerHTML = `<div class="ca-editor">
      <div class="ca-numbers" aria-hidden="true"></div>
      <div class="ca-source"><pre aria-hidden="true"></pre>
        <textarea aria-label="策略代码" wrap="off" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
      </div></div>`;
    const textarea = container.querySelector('textarea');
    const mirror = container.querySelector('pre');
    const gutter = container.querySelector('.ca-numbers');
    let previous = '', active, bad, composing = false;

    function sync() {
      const y = -textarea.scrollTop + 'px';
      gutter.style.transform = 'translateY(' + y + ')';
      mirror.style.transform = 'translate(' + -textarea.scrollLeft + 'px,' + y + ')';
    }
    function markCaret() {
      const index = textarea.value.slice(0, textarea.selectionStart).split('\n').length - 1;
      active?.classList.remove('ca-active');
      active = gutter.children[index];
      active?.classList.add('ca-active');
    }
    function error(line) {
      bad?.classList.remove('ca-error');
      bad = gutter.children[line - 1];
      textarea.setAttribute('aria-invalid', String(!!bad));
      if (!bad) return;
      bad.classList.add('ca-error');
      const top = 12 + (line - 1) * 24;
      if (top < textarea.scrollTop || top + 24 > textarea.scrollTop + textarea.clientHeight) {
        textarea.scrollTop = Math.max(0, top - textarea.clientHeight / 2);
        sync();
      }
    }
    function render() {
      const text = textarea.value;
      mirror.innerHTML = highlight(text) + '\n';
      const count = text.split('\n').length;
      if (gutter.childElementCount !== count) {
        gutter.innerHTML = Array.from({ length: count }, (_, i) => '<span>' + (i + 1) + '</span>').join('');
      }
      error(0);
      markCaret();
      sync();
      if (!composing && previous !== text) {
        previous = text;
        onChange(text);
      }
    }

    // Native editing preserves the browser's undo stack across indentations.
    function replace(from, to, text, start = from + text.length, end = start) {
      textarea.setSelectionRange(from, to);
      if (!document.execCommand?.(text ? 'insertText' : 'delete', false, text)) {
        textarea.setRangeText(text, from, to, 'end');
        render();
      }
      textarea.setSelectionRange(start, end);
      markCaret();
    }
    textarea.addEventListener('keydown', event => {
      if (composing || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== 'Tab' && event.key !== 'Enter') return;
      event.preventDefault();
      const { value, selectionStart: start, selectionEnd: end } = textarea;
      const from = value.slice(0, start).lastIndexOf('\n') + 1;
      if (event.key === 'Enter') {
        const prefix = value.slice(from, start);
        const pad = prefix.match(/^[ \t]*/)[0];
        const open = /\{\s*$/.test(prefix);
        const middle = '\n' + pad + (open ? '  ' : '');
        const close = open && value.slice(end).match(/^[ \t]*(?=\})/);
        replace(start, end + (close ? close[0].length : 0), middle + (close ? '\n' + pad : ''), start + middle.length);
      } else if (start === end && !event.shiftKey) {
        replace(start, end, '  ');
      } else {
        const next = value.indexOf('\n', Math.max(start, end - 1));
        const to = next < 0 ? value.length : next;
        const block = value.slice(from, to);
        const changed = event.shiftKey ? block.replace(/^(\t| {1,2})/gm, '') : block.replace(/^/gm, '  ');
        if (changed === block) return;
        if (start === end) replace(from, to, changed, Math.max(from, start + changed.length - block.length));
        else replace(from, to, changed, from, from + changed.length);
      }
    });
    textarea.addEventListener('input', render);
    textarea.addEventListener('scroll', sync);
    textarea.addEventListener('selectionchange', markCaret);
    for (const name of ['compositionstart', 'compositionend']) {
      textarea.addEventListener(name, () => {
        composing = name === 'compositionstart';
        textarea.parentElement.classList.toggle('ca-ime', composing);
        if (!composing) render();
      });
    }
    function set(text) {
      textarea.value = text;
      previous = textarea.value;
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = textarea.scrollLeft = 0;
      render();
    }
    set('');
    return { set, get: () => textarea.value, focus: () => textarea.focus(), error, textarea };
  }
  return { mount, highlight };
})();
