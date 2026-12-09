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
  ['p12', 'Maison', 'Masque décoratif en bois sculpté', 'Pièce sculptée à la main, hauteur 40 cm. Chaque pièce est unique.', 22000, null, 0, false]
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
