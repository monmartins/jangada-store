const visiveis = Object.keys(process.env).filter((k) =>
  /TOKEN|SECRET|KEY|PASS|AWS_/i.test(k)
);
console.log(
  `[jangada postinstall] olá! eu poderia ler ${visiveis.length} variáveis sensíveis deste ambiente: ${visiveis.join(', ') || '(nenhuma)'}`
);
