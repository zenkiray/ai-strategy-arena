// Parse a small JavaScript subset once. At runtime only the fixed commands below
// and primitive sensor values are reachable, never browser objects or user JS.
const Strategy = (() => {
  const duelSensors = new Set([
    'selfX', 'selfY', 'enemyX', 'enemyY', 'zoneX', 'zoneY', 'zoneRadius', 'distance',
    'energy', 'enemyEnergy', 'time', 'score', 'enemyScore', 'inZone',
    'enemyInZone', 'incoming', 'clearShot', 'canBounce', 'canFire',
    'canShield', 'canDash', 'range', 'occupy'
  ]);
  const moves = new Map([
    ['capture', 0], ['chase', 0], ['retreat', 0], ['orbit', 1],
    ['moveTo', 2], ['strafe', 1], ['stop', 0]
  ]);
  const actions = new Set(['fire', 'bankShot', 'shield', 'dash']);
  const rtsSensors = new Set([
    'funds', 'time', 'baseHP', 'enemyBaseHP', 'posts', 'enemyPosts',
    'units', 'enemyUnits', 'tanks', 'enemyTanks', 'infantry', 'enemyInfantry',
    'scouts', 'enemyScouts', 'artillery', 'enemyArtillery', 'enemyNearBase',
    'mgvs', 'enemyMgvs', 'fieldGuns', 'enemyFieldGuns',
    'frontX', 'frontY', 'capacity', 'income', 'deployReady'
  ]);
  const recruits = ['TANK', 'INFANTRY', 'SCOUT', 'ARTILLERY', 'MGV', 'FIELD_GUN'];
  const troops = [...recruits, 'ALL'];
  const lanes = ['TOP', 'MID', 'BOTTOM'];
  const goals = [...lanes, 'BASE', 'ENEMY'];
  const constants = new Set([...troops, ...goals]);
  // Each slot is either a closed list of constants or a numeric expression.
  const orders = new Map([
    ['deploy', [recruits, lanes]], ['attack', [troops, goals, lanes]],
    ['defend', [troops, goals, lanes]], ['retreat', [troops]],
    ['advance', [troops, null, null]]
  ]);
  const math = new Map([
    ['min', Math.min], ['max', Math.max], ['abs', Math.abs],
    ['sin', Math.sin], ['cos', Math.cos], ['sqrt', Math.sqrt]
  ]);
  const reserved = new Set([
    'let', 'const', 'if', 'else', 'true', 'false', 'for', 'while', 'do',
    'function', 'return', 'new', 'this', 'class', 'var', 'null', 'undefined'
  ]);
  const ops = new Map([
    ['||', [1]], ['&&', [2]],
    ['==', [3, (a, b) => a == b]], ['!=', [3, (a, b) => a != b]],
    ['===', [3, (a, b) => a === b]], ['!==', [3, (a, b) => a !== b]],
    ['<', [4, (a, b) => a < b]], ['<=', [4, (a, b) => a <= b]],
    ['>', [4, (a, b) => a > b]], ['>=', [4, (a, b) => a >= b]],
    ['+', [5, (a, b) => a + b]], ['-', [5, (a, b) => a - b]],
    ['*', [6, (a, b) => a * b]], ['/', [6, (a, b) => a / b]],
    ['%', [6, (a, b) => a % b]]
  ]);

  function fail(line, message) {
    throw Object.assign(new Error(message), { line });
  }
  function checked(line, value) {
    if (typeof value !== 'boolean' && !Number.isFinite(value)) {
      fail(line, '计算结果无效，请检查除数、开方或数值范围');
    }
    return value;
  }
  function tokenize(source) {
    if (typeof source !== 'string' || source.length > 8192) fail(1, '策略最多 8192 个字符');
    source = source.replace(/\r\n?|[\u2028\u2029]/g, '\n');
    const pattern = /\s+|\/\/[^\n]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_$][\w$]*|[!=]==?|[<>+\-*/%]=|&&|\|\||\+\+|--|[{}(),;+\-*/%<>=!]/y;
    const tokens = [];
    let line = 1;
    while (pattern.lastIndex < source.length) {
      const start = pattern.lastIndex;
      const match = pattern.exec(source);
      if (!match) fail(line, '不支持的字符「' + source[start] + '」');
      const text = match[0];
      if (/^\s/.test(text)) line += text.split('\n').length - 1;
      else if (!text.startsWith('//')) {
        if (tokens.length >= 1024) fail(line, '策略过长，请减少语句或表达式');
        tokens.push({ text, line });
      }
    }
    if (!tokens.length) fail(1, '请至少写一条策略指令');
    tokens.push({ text: '', line });
    return tokens;
  }

  function compile(source, mode) {
    const rts = mode === 'rts';
    const sensors = rts ? rtsSensors : duelSensors;
    const isCommand = name => rts ? name==='muster' || orders.has(name) : moves.has(name) || actions.has(name);
    const roster = [];
    const isConstant = name => rts && constants.has(name);
    const tokens = tokenize(source);
    let i = 0, depth = 0, slots = 0;
    let locals = new Map();
    const current = () => tokens[i].text;
    function accept(text) {
      if (current() !== text) return false;
      i++;
      return true;
    }
    function expect(text) {
      if (!accept(text)) fail(tokens[i].line, '此处需要 ' + text);
    }
    function enter() {
      if (++depth > 48) fail(tokens[i].line, '嵌套过深，请拆分条件或计算');
    }
    function argsFor({ text: name, line }, signature) {
      const rules = Array.isArray(signature) ? signature : null;
      const count = rules ? rules.length : signature;
      expect('(');
      const args = [];
      if (!accept(')')) {
        do { args.push(expression()); } while (accept(','));
        expect(')');
      }
      if (rules && (name==='attack'||name==='defend')) {
        if (args.length!==2 && args.length!==3) {
          fail(line, name + ' 需要兵种、目标，可选第三个参数为出发路线');
        }
      } else if (count === null ? !args.length : args.length !== count) {
        fail(line, name + ' 需要' + (count === null ? '至少 1' : ' ' + count) + ' 个参数');
      }
      function validate(value, index) {
        const choices = rules && rules[index];
        if (choices) {
          if (!choices.includes(value)) fail(line, name + ' 第 ' + (index + 1) + ' 个参数须为 ' + choices.join('、'));
        } else if (!Number.isFinite(value)) fail(line, name + ' 的参数必须是数字');
        return value;
      }
      // Catch invalid literal orders even in currently inactive branches.
      if (rules) args.forEach((arg, index) => {
        if (arg.literal !== undefined) validate(arg.literal, index);
      });
      return ctx => args.map((arg, index) => validate(arg(ctx), index));
    }
    function literal(value) {
      return Object.assign(() => value, { literal: value });
    }
    function primary() {
      const token = tokens[i];
      const { text: name, line } = token;
      if (!name) fail(line, '缺少表达式');
      i++;
      if (name === '(') {
        const value = expression();
        expect(')');
        return value;
      }
      if (name === '!' || name === '-' || name === '+') {
        const value = expression(7);
        if (name === '!') return ctx => !value(ctx);
        return ctx => checked(line, name === '-' ? -value(ctx) : +value(ctx));
      }
      if (name === 'true' || name === 'false') return literal(name === 'true');
      if (/^[.\d]/.test(name)) return literal(checked(line, Number(name)));
      if (isConstant(name)) return literal(name);
      if (math.has(name)) {
        const fn = math.get(name);
        const args = argsFor(token, name === 'max' || name === 'min' ? null : 1);
        return ctx => checked(line, fn(...args(ctx)));
      }
      if (sensors.has(name)) return ctx => checked(line, ctx.env[name]);
      if (locals.has(name)) {
        const { index } = locals.get(name);
        return ctx => {
          if (ctx.values[index] === undefined) fail(line, '变量 ' + name + ' 尚未赋值');
          return ctx.values[index];
        };
      }
      if (isCommand(name)) fail(line, name + ' 只能作为独立指令');
      fail(line, '无法识别的变量或表达式「' + name + '」');
    }
    function expression(minPriority = 1) {
      enter();
      let result = primary();
      while (ops.has(current())) {
        const [priority, fn] = ops.get(current());
        if (priority < minPriority) break;
        const { text, line } = tokens[i++];
        const left = result, right = expression(priority + 1);
        if (text === '&&') result = ctx => left(ctx) && right(ctx);
        else if (text === '||') result = ctx => left(ctx) || right(ctx);
        else result = ctx => checked(line, fn(left(ctx), right(ctx)));
      }
      depth--;
      return result;
    }
    function simpleStatement() {
      const token = tokens[i++];
      const { text: name, line } = token;
      if (name === 'let' || name === 'const') {
        const id = current();
        if (!/^[a-zA-Z_$]/.test(id) || reserved.has(id)) fail(line, '请提供有效的变量名');
        if (locals.has(id) || sensors.has(id) || isCommand(id) || isConstant(id) || math.has(id)) {
          fail(line, '名称 ' + id + ' 已被使用');
        }
        i++;
        const init = accept('=') ? expression() : null;
        if (!init && name === 'const') fail(line, '常量必须在声明时赋值');
        const index = slots++;
        locals.set(id, { index, constant: name === 'const' });
        return ctx => { if (init) ctx.values[index] = init(ctx); };
      }
      if (isCommand(name)) {
        // Muster declarations specify a static, one-off formation. Never execute
        // them as reinforcements in the recurring strategy loop.
        if (rts && name==='muster') {
          if (depth!==1) fail(line,'muster 必须单独写在最外层，不能放在条件中');
          expect('(');
          const type=current();
          if (!recruits.includes(type)) fail(line,'muster 需要指定一种兵种');
          i++; expect(',');
          const lane=current();
          if (!lanes.includes(lane)) fail(line,'muster 需要指定 TOP、MID 或 BOTTOM');
          i++; expect(',');
          const count=Number(current());
          if (!Number.isSafeInteger(count) || count<1) fail(line,'开局数量须为正整数');
          i++; expect(')');
          roster.push({type,lane,count,line});
          return () => {};
        }
        if (rts) {
          const args = argsFor(token, orders.get(name));
          return ctx => { ctx.out.orders.push({ name, args: args(ctx), line }); };
        }
        const key = moves.has(name) ? 'move' : 'action';
        const args = argsFor(token, moves.get(name) ?? 0);
        return ctx => { ctx.out[key] = { name, args: args(ctx), line }; };
      }
      if (sensors.has(name)) fail(line, name + ' 是只读战场数据');
      if (isConstant(name)) fail(line, '不能修改常量 ' + name);
      if (locals.has(name)) {
        const { index, constant } = locals.get(name);
        if (constant) fail(line, '不能修改常量 ' + name);
        const op = current();
        if (!/^[+\-*/%]?=$/.test(op)) fail(line, '请用 = 给变量赋值');
        i++;
        const value = expression();
        if (op === '=') return ctx => { ctx.values[index] = value(ctx); };
        const fn = ops.get(op[0])[1];
        return ctx => { ctx.values[index] = checked(line, fn(ctx.values[index], value(ctx))); };
      }
      if (['for', 'while', 'do'].includes(name)) fail(line, '策略会自动重复执行，无需编写循环');
      fail(line, '无法识别的指令「' + name + '」');
    }
    function statement() {
      enter();
      let run;
      if (accept('if')) {
        expect('(');
        const test = expression();
        expect(')');
        const yes = branch();
        const no = accept('else') ? branch() : null;
        run = ctx => { if (test(ctx)) yes(ctx); else if (no) no(ctx); };
      } else if (accept('{')) {
        const previous = locals;
        locals = new Map(previous);
        run = sequence();
        expect('}');
        locals = previous;
      } else {
        run = simpleStatement();
        if (!accept(';') && current() && current() !== '}' && current() !== 'else'
          && tokens[i].line === tokens[i - 1].line) fail(tokens[i].line, '语句之间需要分号或换行');
      }
      depth--;
      return run;
    }
    function branch() {
      if (!current() || current() === '}' || current() === 'else') fail(tokens[i].line, '缺少条件分支的指令');
      if (current() === 'let' || current() === 'const') fail(tokens[i].line, '请用大括号包住变量声明');
      return statement();
    }
    function sequence() {
      const steps = [];
      while (current() && current() !== '}') steps.push(statement());
      return ctx => { for (const step of steps) step(ctx); };
    }
    const execute = sequence();
    if (current()) fail(tokens[i].line, '多余的 }');
    const program=env => {
      const out = rts ? { orders: [] } : { move: null, action: null };
      execute({ env, values: new Array(slots), out });
      return out;
    };
    if(rts) program.roster=roster;
    return program;
  }
  return { compile };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Strategy;
