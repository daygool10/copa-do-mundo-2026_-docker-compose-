// Grupos do sorteio oficial da FIFA — Copa do Mundo 2026
// (Sorteio realizado em 5 de dezembro de 2025, Kennedy Center, Washington DC)
// Vagas de repescagem ainda a definir aparecem com nome provisório.

window.WC2026_GROUPS = {
  A: [
    { name: 'México',           code: 'mx' },
    { name: 'Coreia do Sul',    code: 'kr' },
    { name: 'África do Sul',    code: 'za' },
    { name: 'República Tcheca', code: 'cz' }
  ],
  B: [
    { name: 'Canadá',           code: 'ca' },
    { name: 'Suíça',            code: 'ch' },
    { name: 'Catar',            code: 'qa' },
    { name: 'Bósnia e Herzegovina', code: 'ba'}
  ],
  C: [
    { name: 'Brasil',  code: 'br' },
    { name: 'Marrocos',code: 'ma' },
    { name: 'Escócia', code: 'gb-sct' },
    { name: 'Haiti',   code: 'ht' }
  ],
  D: [
    { name: 'Estados Unidos',   code: 'us' },
    { name: 'Austrália',        code: 'au' },
    { name: 'Paraguai',         code: 'py' },
    { name: 'Turquia',          code: 'tr' }
  ],
  E: [
    { name: 'Alemanha',     code: 'de' },
    { name: 'Equador',      code: 'ec' },
    { name: 'Costa do Marfim', code: 'ci' },
    { name: 'Curaçao',      code: 'cw' }
  ],
  F: [
    { name: 'Holanda',          code: 'nl' },
    { name: 'Japão',            code: 'jp' },
    { name: 'Tunísia',          code: 'tn' },
    { name: 'Suécia',code: 'se' }
  ],
  G: [
    { name: 'Bélgica',     code: 'be' },
    { name: 'Irã',         code: 'ir' },
    { name: 'Egito',       code: 'eg' },
    { name: 'Nova Zelândia', code: 'nz' }
  ],
  H: [
    { name: 'Espanha',     code: 'es' },
    { name: 'Uruguai',     code: 'uy' },
    { name: 'Arábia Saudita', code: 'sa' },
    { name: 'Cabo Verde',  code: 'cv' }
  ],
  I: [
    { name: 'França',       code: 'fr' },
    { name: 'Senegal',      code: 'sn' },
    { name: 'Noruega',      code: 'no' },
    { name: 'Iraque', code: 'iq' }
  ],
  J: [
    { name: 'Argentina', code: 'ar' },
    { name: 'Áustria',   code: 'at' },
    { name: 'Argélia',   code: 'dz' },
    { name: 'Jordânia',  code: 'jo' }
  ],
  K: [
    { name: 'Portugal',     code: 'pt' },
    { name: 'Colômbia',     code: 'co' },
    { name: 'Uzbequistão',  code: 'uz' },
    { name: 'República Democrática do Congo', code: 'cd' }
  ],
  L: [
    { name: 'Inglaterra', code: 'gb-eng' },
    { name: 'Croácia',    code: 'hr' },
    { name: 'Panamá',     code: 'pa' },
    { name: 'Gana',       code: 'gh' }
  ]
};

window.flagUrl = function (code) {
  if (!code || code === 'un') {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="28"><rect width="40" height="28" fill="#2a3270"/><text x="20" y="19" font-size="12" text-anchor="middle" fill="#fff" font-family="sans-serif">?</text></svg>`
    );
  }
  return `https://flagcdn.com/w80/${code}.png`;
};
