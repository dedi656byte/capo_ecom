'use strict';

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

module.exports = RAW.map((r, i) => ({
  id: r[0],
  category: r[1],
  name: r[2],
  description: r[3],
  price: r[4],
  comparePrice: r[5],
  stock: r[6],
  featured: r[7],
  sort: (i + 1) * 10
}));
