import type { AddonGroup, MenuCategory, MenuItem, TaxClass } from "@/types/pos";

// Sample data only. Replace with API responses once the Laravel backend is connected.
// Tax rates are sample values. Each restaurant must confirm its rates with its tax advisor
// and set them in Settings > Tax configuration.

export const taxClasses: Record<string, TaxClass> = {
  gst_5: { id: "gst_5", name: "GST 5% (restaurant service)", rate: 5, inclusive: false, hsnSac: "996331" },
  gst_40_mrp: { id: "gst_40_mrp", name: "GST 40% (aerated drinks, MRP inclusive)", rate: 40, inclusive: true, hsnSac: "2202" },
  gst_5_mrp: { id: "gst_5_mrp", name: "GST 5% (packaged water, MRP inclusive)", rate: 5, inclusive: true, hsnSac: "2201" },
};

export const menuCategories: MenuCategory[] = [
  { id: "starters", name: "Starters", icon: "salad" },
  { id: "mains", name: "Main Course", icon: "cooking-pot" },
  { id: "breads", name: "Breads & Rice", icon: "wheat" },
  { id: "pizza", name: "Pizza", icon: "pizza" },
  { id: "burgers", name: "Burgers", icon: "sandwich" },
  { id: "beverages", name: "Beverages", icon: "coffee" },
  { id: "desserts", name: "Desserts", icon: "ice-cream" },
];

const pizzaSizes = (regular: number) => [
  { id: "reg", name: "Regular 8\"", price: regular },
  { id: "med", name: "Medium 10\"", price: regular + 150 },
  { id: "lrg", name: "Large 12\"", price: regular + 290 },
];

const pizzaToppings: AddonGroup = {
  id: "pz_top",
  name: "Extra toppings",
  min: 0,
  max: 4,
  options: [
    { id: "cheese", name: "Extra cheese", price: 60 },
    { id: "jalapeno", name: "Jalapeños", price: 40 },
    { id: "olives", name: "Black olives", price: 40 },
    { id: "paneer", name: "Paneer cubes", price: 70 },
    { id: "mushroom", name: "Mushrooms", price: 50 },
  ],
};

const crust: AddonGroup = {
  id: "pz_crust",
  name: "Crust",
  min: 1,
  max: 1,
  options: [
    { id: "classic", name: "Classic hand-tossed", price: 0 },
    { id: "thin", name: "Thin crust", price: 0 },
    { id: "stuffed", name: "Cheese burst", price: 99 },
  ],
};

const burgerAddons: AddonGroup = {
  id: "bg_add",
  name: "Add-ons",
  min: 0,
  max: 3,
  options: [
    { id: "cheese", name: "Cheese slice", price: 30 },
    { id: "fries", name: "Make it a meal (fries + drink)", price: 129 },
    { id: "egg", name: "Fried egg", price: 35 },
  ],
};

const spiceLevel: AddonGroup = {
  id: "spice",
  name: "Spice level",
  min: 1,
  max: 1,
  options: [
    { id: "mild", name: "Mild", price: 0 },
    { id: "medium", name: "Medium", price: 0 },
    { id: "hot", name: "Hot", price: 0 },
  ],
};

const curryPortion = (full: number) => [
  { id: "half", name: "Half", price: Math.round(full * 0.6) },
  { id: "full", name: "Full", price: full },
];

export const menuItems: MenuItem[] = [
  // Starters
  { id: "st_paneer_tikka", name: "Paneer Tikka", categoryId: "starters", description: "Cottage cheese, tandoor-grilled with hung-curd marinade", price: 289, diet: "veg", taxClassId: "gst_5", available: true, popular: true, spicy: true, addonGroups: [spiceLevel] },
  { id: "st_hara_kebab", name: "Hara Bhara Kebab", categoryId: "starters", description: "Spinach, green peas and potato patties", price: 229, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "st_crispy_corn", name: "Crispy Corn Pepper Salt", categoryId: "starters", description: "Fried sweet corn tossed with pepper and spring onion", price: 219, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "st_chilli_paneer", name: "Chilli Paneer Dry", categoryId: "starters", description: "Indo-Chinese wok-tossed paneer with peppers", price: 269, diet: "veg", taxClassId: "gst_5", available: true, spicy: true },
  { id: "st_chicken_tikka", name: "Chicken Tikka", categoryId: "starters", description: "Boneless chicken, smoky tandoor finish", price: 339, diet: "non_veg", taxClassId: "gst_5", available: true, popular: true, spicy: true, addonGroups: [spiceLevel] },
  { id: "st_chicken_65", name: "Chicken 65", categoryId: "starters", description: "Chennai-style fried chicken with curry leaves", price: 319, diet: "non_veg", taxClassId: "gst_5", available: true, spicy: true },
  { id: "st_fish_amritsari", name: "Amritsari Fish", categoryId: "starters", description: "Gram-flour battered basa, carom and chilli", price: 379, diet: "non_veg", taxClassId: "gst_5", available: false },
  { id: "st_egg_bhurji", name: "Masala Egg Bhurji", categoryId: "starters", description: "Spiced scrambled eggs with pav", price: 179, diet: "egg", taxClassId: "gst_5", available: true },

  // Main course
  { id: "mn_dal_makhani", name: "Dal Makhani", categoryId: "mains", description: "Black lentils slow-cooked overnight with butter and cream", price: 299, diet: "veg", taxClassId: "gst_5", available: true, popular: true, variants: curryPortion(299) },
  { id: "mn_paneer_butter", name: "Paneer Butter Masala", categoryId: "mains", description: "Paneer in a rich tomato and cashew gravy", price: 329, diet: "veg", taxClassId: "gst_5", available: true, popular: true, variants: curryPortion(329) },
  { id: "mn_kadai_veg", name: "Kadai Vegetable", categoryId: "mains", description: "Seasonal vegetables with kadai masala", price: 279, diet: "veg", taxClassId: "gst_5", available: true, spicy: true, variants: curryPortion(279) },
  { id: "mn_palak_paneer", name: "Palak Paneer", categoryId: "mains", description: "Paneer in smooth spinach gravy", price: 309, diet: "veg", taxClassId: "gst_5", available: true, variants: curryPortion(309) },
  { id: "mn_butter_chicken", name: "Butter Chicken", categoryId: "mains", description: "Tandoori chicken in velvety makhani gravy", price: 389, diet: "non_veg", taxClassId: "gst_5", available: true, popular: true, variants: curryPortion(389) },
  { id: "mn_mutton_rogan", name: "Mutton Rogan Josh", categoryId: "mains", description: "Kashmiri-style slow-cooked mutton", price: 469, diet: "non_veg", taxClassId: "gst_5", available: true, spicy: true, variants: curryPortion(469) },
  { id: "mn_egg_curry", name: "Egg Curry", categoryId: "mains", description: "Boiled eggs in onion-tomato masala", price: 249, diet: "egg", taxClassId: "gst_5", available: true },

  // Breads & rice
  { id: "br_butter_naan", name: "Butter Naan", categoryId: "breads", description: "Tandoor naan brushed with butter", price: 69, diet: "veg", taxClassId: "gst_5", available: true, popular: true },
  { id: "br_garlic_naan", name: "Garlic Naan", categoryId: "breads", description: "Naan with garlic and coriander", price: 79, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "br_tandoori_roti", name: "Tandoori Roti", categoryId: "breads", description: "Whole wheat, tandoor-baked", price: 39, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "br_laccha", name: "Laccha Paratha", categoryId: "breads", description: "Layered flaky whole wheat paratha", price: 69, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "br_jeera_rice", name: "Jeera Rice", categoryId: "breads", description: "Basmati rice tempered with cumin", price: 189, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "br_veg_biryani", name: "Veg Dum Biryani", categoryId: "breads", description: "Basmati, vegetables, saffron; served with raita", price: 299, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "br_chicken_biryani", name: "Hyderabadi Chicken Biryani", categoryId: "breads", description: "Dum-cooked with mirchi ka salan and raita", price: 379, diet: "non_veg", taxClassId: "gst_5", available: true, popular: true, variants: [{ id: "reg", name: "Regular", price: 379 }, { id: "fam", name: "Family pack (serves 3)", price: 899 }] },

  // Pizza
  { id: "pz_margherita", name: "Margherita", categoryId: "pizza", description: "San Marzano tomato, mozzarella, basil", price: 299, diet: "veg", taxClassId: "gst_5", available: true, popular: true, variants: pizzaSizes(299), addonGroups: [crust, pizzaToppings] },
  { id: "pz_farmhouse", name: "Farmhouse", categoryId: "pizza", description: "Onion, capsicum, tomato, mushroom", price: 369, diet: "veg", taxClassId: "gst_5", available: true, variants: pizzaSizes(369), addonGroups: [crust, pizzaToppings] },
  { id: "pz_paneer_tikka", name: "Paneer Tikka Pizza", categoryId: "pizza", description: "Tandoori paneer, onion, mint mayo", price: 399, diet: "veg", taxClassId: "gst_5", available: true, spicy: true, variants: pizzaSizes(399), addonGroups: [crust, pizzaToppings] },
  { id: "pz_bbq_chicken", name: "BBQ Chicken", categoryId: "pizza", description: "Smoked chicken, BBQ sauce, red onion", price: 449, diet: "non_veg", taxClassId: "gst_5", available: true, variants: pizzaSizes(449), addonGroups: [crust, pizzaToppings] },

  // Burgers
  { id: "bg_aloo_tikki", name: "Aloo Tikki Burger", categoryId: "burgers", description: "Spiced potato patty, mint mayo", price: 149, diet: "veg", taxClassId: "gst_5", available: true, addonGroups: [burgerAddons] },
  { id: "bg_paneer", name: "Crispy Paneer Burger", categoryId: "burgers", description: "Crumbed paneer, peri-peri sauce, slaw", price: 219, diet: "veg", taxClassId: "gst_5", available: true, popular: true, addonGroups: [burgerAddons] },
  { id: "bg_chicken", name: "Classic Chicken Burger", categoryId: "burgers", description: "Grilled chicken, lettuce, burger sauce", price: 249, diet: "non_veg", taxClassId: "gst_5", available: true, addonGroups: [burgerAddons] },
  { id: "bg_double", name: "Double Smash Burger", categoryId: "burgers", description: "Two smashed chicken patties, cheddar", price: 329, diet: "non_veg", taxClassId: "gst_5", available: false, addonGroups: [burgerAddons] },

  // Beverages
  { id: "bv_masala_chai", name: "Masala Chai", categoryId: "beverages", description: "Assam tea with ginger and cardamom", price: 59, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "bv_filter_coffee", name: "Filter Coffee", categoryId: "beverages", description: "South Indian decoction coffee", price: 79, diet: "veg", taxClassId: "gst_5", available: true, popular: true },
  { id: "bv_sweet_lassi", name: "Lassi", categoryId: "beverages", description: "Thick churned yoghurt drink", price: 119, diet: "veg", taxClassId: "gst_5", available: true, variants: [{ id: "sweet", name: "Sweet", price: 119 }, { id: "salted", name: "Salted", price: 109 }, { id: "mango", name: "Mango", price: 149 }] },
  { id: "bv_fresh_lime", name: "Fresh Lime Soda", categoryId: "beverages", description: "Sweet, salted or mixed", price: 99, diet: "veg", taxClassId: "gst_5", available: true, variants: [{ id: "sweet", name: "Sweet", price: 99 }, { id: "salted", name: "Salted", price: 99 }, { id: "mixed", name: "Mixed", price: 99 }] },
  { id: "bv_cold_coffee", name: "Cold Coffee", categoryId: "beverages", description: "Blended with vanilla ice cream", price: 169, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "bv_coke", name: "Coca-Cola (300 ml can)", categoryId: "beverages", description: "Sold at MRP, GST included", price: 40, diet: "veg", taxClassId: "gst_40_mrp", available: true },
  { id: "bv_water", name: "Packaged Water (1 L)", categoryId: "beverages", description: "Sold at MRP, GST included", price: 20, diet: "veg", taxClassId: "gst_5_mrp", available: true },

  // Desserts
  { id: "ds_gulab_jamun", name: "Gulab Jamun (2 pcs)", categoryId: "desserts", description: "Warm khoya dumplings in rose syrup", price: 119, diet: "veg", taxClassId: "gst_5", available: true, popular: true },
  { id: "ds_rasmalai", name: "Rasmalai (2 pcs)", categoryId: "desserts", description: "Chenna discs in saffron milk", price: 149, diet: "veg", taxClassId: "gst_5", available: true },
  { id: "ds_brownie", name: "Walnut Brownie with Ice Cream", categoryId: "desserts", description: "Warm brownie, vanilla scoop, chocolate sauce", price: 199, diet: "egg", taxClassId: "gst_5", available: true },
  { id: "ds_kulfi", name: "Malai Kulfi", categoryId: "desserts", description: "Traditional reduced-milk kulfi with pistachio", price: 129, diet: "veg", taxClassId: "gst_5", available: true },
];

export const menuItemsById: Record<string, MenuItem> = Object.fromEntries(menuItems.map((i) => [i.id, i]));
