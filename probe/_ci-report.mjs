// CI 结果呈现（2026-11-29 · polish5 第 2 项）—— 纯函数，verify-all 调用，gate-tags-unit 单测。
//
// 目的：Kyle 不登录 GitHub 也能在 Actions 页面一眼看到"哪道门红、为什么"：
//   · 每道红门打一行 `::error title=<门名>::<一句原因>`（GitHub 把它渲染成运行页顶部的红色注解）；
//   · 汇总表（门 / 结果 / 耗时）追加进 $GITHUB_STEP_SUMMARY（运行页正文）。
// 只在 GITHUB_ACTIONS=true 时由 verify-all 输出，本机跑零变化。

/** 工作流命令的转义（GitHub 文档：% \r \n 必须转义；title 属性里还要转 : 与 ,）。 */
export function escapeData(s){
  return String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}
export function escapeProp(s){
  return escapeData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/** 从门的输出里挑"一句原因"：优先第一条 ✗ 行，其次 FAIL / Error / 异常 行，再次退出码 / 信号。 */
export function firstReason(stdout = '', stderr = '', status = null, signal = null){
  const lines = (String(stdout) + '\n' + String(stderr)).split('\n').map(l => l.trim()).filter(Boolean);
  const pick = lines.find(l => l.includes('✗')) ||
               lines.find(l => /\bFAIL|Error\b|异常|TimeoutError|not ok/.test(l));
  let r = pick ? pick.replace(/^[\s✗✓·\-–—>]+/, '') : '';
  if (!r) r = signal ? `被信号 ${signal} 终止（多半是超过测量预算）` : `exit=${status}`;
  return r.length > 200 ? r.slice(0, 197) + '…' : r;
}

/** 一行 ::error 注解。 */
export function annotation(name, reason){
  return `::error title=${escapeProp(name)}::${escapeData(reason)}`;
}

/** Markdown 表格单元格转义（| 与换行）。 */
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

/**
 * 汇总表。rows: [{ name, ok, flaky, secs, reason }]
 * 返回 markdown 字符串（中文表头：门 / 结果 / 耗时）。
 */
export function summaryMarkdown(rows, { title = '门禁汇总' } = {}){
  const pass = rows.filter(r => r.ok && !r.flaky).length;
  const flaky = rows.filter(r => r.ok && r.flaky).length;
  const fail = rows.filter(r => !r.ok).length;
  const head = `### ${cell(title)}：${fail ? '❌' : '✅'} 通过 ${pass} · 偶发 ${flaky} · 失败 ${fail}（共 ${rows.length} 道）\n\n`;
  const table = ['| 门 | 结果 | 耗时 |', '|---|---|---|'];
  for (const r of rows){
    const res = !r.ok ? `❌ 失败：${cell(r.reason || '')}` : r.flaky ? '⚠️ 偶发（重跑通过）' : '✅ 通过';
    table.push(`| ${cell(r.name)} | ${res} | ${(+r.secs || 0).toFixed(1)}s |`);
  }
  return head + table.join('\n') + '\n';
}
