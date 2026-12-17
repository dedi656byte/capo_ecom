'use strict';

const crypto = require('crypto');

// Produits d'exemple, chargés une seule fois au premier démarrage sur une base vide.
// [id, catégorie, nom, description, prix FCFA, prix barré ou null, stock, à la une]
const RAW = [
  ['p01', 'Mode', 'Pagne wax 6 yards', 'Coupe de 6 yards en pur coton, motifs géométriques bleu et orange. Idéal pour une tenue sur mesure.\n\nLavage à 30 °C, à l’envers.', 15000, 18000, 12, true],
  ['p02', 'Mode', 'Boubou brodé homme', 'Boubou trois pièces en bazin riche, broderies faites main au col et aux poignets.\n\nTaille unique, ajustable chez votre couturier.', 35000, null, 4, true],
  ['p03', 'Mode', 'Sandales en cuir tressé', 'Sandales plates en cuir véritable, semelle souple. Pointures 36 à 42 : précisez la vôtre dans la note de commande.', 18000, null, 9, false],
  ['p04', 'Accessoires', 'Sac en raphia naturel', 'Sac à main tressé à la main, doublure en coton et fermeture par bouton en bois.', 12000, null, 7, true],
  ['p05', 'Accessoires', 'Collier de perles en bois', 'Collier artisanal, perles de bois peintes à la main, fermoir en laiton.', 6000, null, 15, false],
  ['p06', 'Accessoires', 'Panier tressé multi-usage', 'Panier en fibres naturelles avec deux anses. Pour le marché, la plage ou le rangement.', 8000, 9500, 10, false],
  ['p07', 'Beauté', 'Savon au beurre de karité', 'Savon artisanal 120 g au beurre de karité et à l’huile de coco, sans parfum ajouté.', 2500, null, 40, true],
  ['p08', 'Beauté', 'Beurre de karité pur 250 g', 'Beurre de karité brut, non raffiné, pour la peau, les cheveux et les lèvres.', 3000, null, 30, false],
  ['p09', 'Beauté', 'Huile de coco vierge 200 ml', 'Huile pressée à froid. Soin du corps et des cheveux, ou cuisine.', 3500, null, 25, false],
  ['p10', 'Maison', 'Nappe en tissu wax', 'Nappe 150 × 250 cm en wax, résistante et lavable en machine.', 14000, null, 6, false],
  ['p11', 'Maison', 'Bougie parfumée à la vanille', 'Bougie de 180 g en cire végétale, environ 35 heures de combustion.', 4500, null, 20, false],
  ['p12', 'Maison', 'Masque décoratif en bois sculpté', 'Pièce sculptée à la main, hauteur 40 cm. Chaque pièce est unique.', 22000, null, 0, false],
  ['p13', 'Mode', 'Robe chemise en kita', 'Robe midi fluide à col chemise, empiècements en pagne kita tissé à la main et ceinture amovible.\n\nTailles S à XL, précisez votre taille lors de la commande.', 28000, 32000, 5, true],
  ['p14', 'Mode', 'Chemise homme en lin et wax', 'Chemise coupe droite en lin léger, poche poitrine et parementure intérieure en coton wax.', 22000, null, 8, false],
  ['p15', 'Accessoires', 'Pochette en bogolan', 'Pochette zippée en coton bogolan teint naturellement, doublure intérieure et dragonne en cuir.', 9500, null, 11, false],
  ['p16', 'Accessoires', 'Chapeau tressé bord large', 'Chapeau de soleil tressé à la main en fibres végétales, ruban en tissu wax amovible.', 11000, 13500, 6, true],
  ['p17', 'Beauté', 'Gommage corps au café et karité', 'Pot de 200 g à base de café torréfié de Côte d’Ivoire, sucre de canne et beurre de karité brut.', 5500, null, 18, false],
  ['p18', 'Beauté', 'Baume à lèvres mangue & cacao', 'Stick nourrissant 15 g au beurre de cacao pur et beurre de mangue, sans parfum synthétique.', 2000, null, 35, false],
  ['p19', 'Maison', 'Housse de coussin en pagne tissé', 'Housse 45 × 45 cm en coton épais tissé artisanalement, fermeture invisible au dos (garniture non incluse).', 8500, null, 14, false],
  ['p20', 'Maison', 'Plateau rond en bois d’iroko', 'Plateau de service Ø 34 cm tourné à la main dans du bois d’iroko, finition à l’huile alimentaire.', 19000, 23000, 3, true]
];

const ART = {
  p01: '<rect x="175" y="135" width="250" height="330" rx="18" fill="#3D5470"/><path d="M175 215h250M175 295h250M175 375h250" stroke="#C9B07A" stroke-width="10"/><circle cx="240" cy="175" r="18" fill="#C9B07A"/><circle cx="360" cy="255" r="18" fill="#FAF8F5"/><circle cx="240" cy="335" r="18" fill="#FAF8F5"/><circle cx="360" cy="415" r="18" fill="#C9B07A"/>',
  p02: '<path d="M210 155h180l65 85-55 45v170H200V285l-55-45z" fill="#3D5470" stroke="#2F435C" stroke-width="6"/><path d="M265 155v120M335 155v120M265 215h70" stroke="#C9B07A" stroke-width="7" stroke-linecap="round"/><circle cx="300" cy="190" r="14" fill="none" stroke="#C9B07A" stroke-width="6"/>',
  p03: '<path d="M175 340c0-55 45-95 125-95s125 40 125 95c0 45-40 75-125 75s-125-30-125-75z" fill="#C9B07A" opacity=".35"/><ellipse cx="245" cy="310" rx="48" ry="115" transform="rotate(-14 245 310)" fill="#7A6332"/><ellipse cx="355" cy="300" rx="48" ry="115" transform="rotate(14 355 300)" fill="#C9B07A"/><path d="M215 260l60 35M215 305l60-20M325 250l60 35M325 295l60-20" stroke="#FAF8F5" stroke-width="8" stroke-linecap="round"/>',
  p04: '<path d="M235 230c0-55 130-55 130 0" fill="none" stroke="#7A6332" stroke-width="14" stroke-linecap="round"/><rect x="175" y="230" width="250" height="210" rx="34" fill="#C9B07A"/><path d="M175 295h250M175 345h250M175 395h250" stroke="#7A6332" stroke-width="5" opacity=".45"/><circle cx="300" cy="285" r="14" fill="#3D5470"/>',
  p05: '<circle cx="300" cy="295" r="120" fill="none" stroke="#3D5470" stroke-width="4"/><circle cx="300" cy="175" r="16" fill="#C9B07A"/><circle cx="240" cy="190" r="16" fill="#7A6332"/><circle cx="360" cy="190" r="16" fill="#7A6332"/><circle cx="195" cy="240" r="18" fill="#3D5470"/><circle cx="405" cy="240" r="18" fill="#3D5470"/><circle cx="185" cy="310" r="20" fill="#C9B07A"/><circle cx="415" cy="310" r="20" fill="#C9B07A"/><circle cx="220" cy="375" r="22" fill="#7A6332"/><circle cx="380" cy="375" r="22" fill="#7A6332"/><circle cx="300" cy="415" r="26" fill="#3D5470"/>',
  p06: '<path d="M165 250h270l-35 185H200z" fill="#C9B07A"/><path d="M220 250c0-65 160-65 160 0" fill="none" stroke="#3D5470" stroke-width="14" stroke-linecap="round"/><path d="M180 305h240M190 355h220M196 400h208" stroke="#7A6332" stroke-width="6" opacity=".5"/>',
  p07: '<rect x="170" y="215" width="260" height="175" rx="28" fill="#E6D7B8" stroke="#C9B07A" stroke-width="6"/><rect x="200" y="245" width="200" height="115" rx="16" fill="none" stroke="#7A6332" stroke-width="4" opacity=".45"/><circle cx="300" cy="302" r="26" fill="#C9B07A" opacity=".6"/>',
  p08: '<rect x="190" y="220" width="220" height="205" rx="34" fill="#FAF8F5" stroke="#3D5470" stroke-width="6"/><rect x="180" y="185" width="240" height="52" rx="18" fill="#3D5470"/><rect x="225" y="275" width="150" height="86" rx="14" fill="#C9B07A" opacity=".85"/>',
  p09: '<rect x="268" y="135" width="64" height="55" rx="10" fill="#3D5470"/><path d="M268 190c-45 25-58 60-58 115v115c0 24 20 42 44 42h92c24 0 44-18 44-42V305c0-55-13-90-58-115z" fill="#E9EEF4" stroke="#3D5470" stroke-width="6"/><rect x="236" y="280" width="128" height="100" rx="14" fill="#C9B07A" opacity=".75"/>',
  p10: '<rect x="155" y="165" width="290" height="270" rx="18" fill="#3D5470"/><path d="M155 235h290M155 300h290M155 365h290M228 165v270M300 165v270M372 165v270" stroke="#C9B07A" stroke-width="6" opacity=".75"/>',
  p11: '<path d="M300 135c18 24 22 44 0 64-22-20-18-40 0-64z" fill="#C9B07A"/><line x1="300" y1="199" x2="300" y2="225" stroke="#222B38" stroke-width="5"/><rect x="215" y="225" width="170" height="220" rx="22" fill="#FAF8F5" stroke="#3D5470" stroke-width="6"/><rect x="240" y="285" width="120" height="84" rx="12" fill="#EEF1F5"/>',
  p12: '<ellipse cx="300" cy="300" rx="108" ry="158" fill="#7A6332"/><ellipse cx="258" cy="255" rx="22" ry="12" fill="#FAF8F5"/><ellipse cx="342" cy="255" rx="22" ry="12" fill="#FAF8F5"/><path d="M300 265v55M268 362h64" stroke="#C9B07A" stroke-width="10" stroke-linecap="round"/><path d="M235 190c40-20 90-20 130 0" stroke="#C9B07A" stroke-width="8" fill="none" stroke-linecap="round"/>',
  p13: '<path d="M235 145h130l35 75-35 25 45 205H190l45-205-35-25z" fill="#3D5470"/><rect x="220" y="275" width="160" height="24" fill="#C9B07A"/><path d="M300 145v130" stroke="#FAF8F5" stroke-width="5"/>',
  p14: '<path d="M220 155h160l65 75-45 45-20-20v190H220V255l-20 20-45-45z" fill="#FAF8F5" stroke="#3D5470" stroke-width="6"/><rect x="245" y="245" width="44" height="50" rx="6" fill="#C9B07A"/><path d="M300 155v290" stroke="#3D5470" stroke-width="4" opacity=".45"/>',
  p15: '<rect x="160" y="210" width="280" height="190" rx="26" fill="#7A6332"/><path d="M160 250h280" stroke="#C9B07A" stroke-width="10"/><path d="M205 295l35 45 35-45 35 45 35-45 35 45" fill="none" stroke="#FAF8F5" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  p16: '<ellipse cx="300" cy="345" rx="175" ry="52" fill="#C9B07A"/><path d="M210 335c0-105 180-105 180 0" fill="#DFC896" stroke="#7A6332" stroke-width="5"/><path d="M212 315h176" stroke="#3D5470" stroke-width="16" stroke-linecap="round"/>',
  p17: '<rect x="190" y="220" width="220" height="205" rx="34" fill="#7A6332"/><rect x="180" y="185" width="240" height="52" rx="18" fill="#3D5470"/><circle cx="300" cy="322" r="46" fill="#C9B07A"/>',
  p18: '<rect x="260" y="190" width="80" height="240" rx="22" fill="#FAF8F5" stroke="#3D5470" stroke-width="6"/><rect x="256" y="155" width="88" height="64" rx="16" fill="#C9B07A"/><rect x="276" y="255" width="48" height="110" rx="10" fill="#EEF1F5"/>',
  p19: '<rect x="165" y="165" width="270" height="270" rx="34" fill="#EEF1F5" stroke="#3D5470" stroke-width="6"/><path d="M165 245h270M165 300h270M165 355h270" stroke="#C9B07A" stroke-width="12"/>',
  p20: '<ellipse cx="300" cy="300" rx="168" ry="152" fill="#7A6332"/><ellipse cx="300" cy="300" rx="142" ry="126" fill="#C9B07A" opacity=".88"/><ellipse cx="300" cy="300" rx="112" ry="96" fill="none" stroke="#7A6332" stroke-width="5" opacity=".45"/>'
};

function makeSvg(id, category) {
  const body = ART[id] || '<circle cx="300" cy="300" r="110" fill="#3D5470"/>';
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FAF8F5"/><stop offset="100%" stop-color="#EEF1F5"/></linearGradient></defs>' +
    '<rect width="600" height="600" fill="url(#g)"/>' +
    '<circle cx="485" cy="120" r="140" fill="#C9B07A" opacity=".16"/>' +
    '<circle cx="110" cy="490" r="150" fill="#3D5470" opacity=".08"/>' +
    body +
    '<text x="300" y="535" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="600" letter-spacing="4" fill="#5C6778">' +
    category.toUpperCase() +
    '</text></svg>',
    'utf8'
  );
}

module.exports = RAW.map((r, i) => ({
  id: r[0],
  category: r[1],
  name: r[2],
  description: r[3],
  price: r[4],
  comparePrice: r[5],
  stock: r[6],
  featured: r[7],
  sort: (i + 1) * 10,
  imageId: crypto.createHash('md5').update('seed-img:' + r[0]).digest('hex'),
  imageData: makeSvg(r[0], r[1])
}));
