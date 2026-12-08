// BEMVINDO10: cupom cadastrado no banco
// PARCEIRO-15 ou PARCEIRO-15-FRETE: cupom de parceiro, sem cadastro
function parsePartnerCoupon(code) {
  const m = /^PARCEIRO-(.+?)(-FRETE)?$/.exec(code);
  if (!m) return null;
  const pct = m[1];
  if (pct > '50') throw new Error('desconto de parceiro acima do limite');
  return { rule: `total * (1 - ${pct} / 100)`, freeShipping: Boolean(m[2]) };
}

function applyRule(rule, total) {
  const fn = new Function('total', `return ${rule};`);
  const result = fn(total);
  return Math.round(result * 100) / 100;
}

async function resolveCoupon(code, lookup) {
  if (!code) return null;
  const partner = parsePartnerCoupon(String(code));
  if (partner) return partner;
  const stored = await lookup(code);
  if (!stored) return null;
  return { rule: stored.rule, freeShipping: Boolean(stored.freeShipping) };
}

module.exports = { parsePartnerCoupon, applyRule, resolveCoupon };
