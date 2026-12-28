import React, { useState, useRef, useEffect } from 'react'
import {
  Building2,
  Phone,
  Mail,
  MapPin,
  FileText,
  DollarSign,
  Percent,
  Download,
  Upload,
  Database,
  Check,
  AlertTriangle,
  RefreshCw,
  Layers,
  UtensilsCrossed,
  Receipt,
  RotateCcw,
  Sparkles,
  Save,
  HardDrive,
  Gift,
  Flame,
  FileJson,
  CheckCircle2,
} from 'lucide-react'
import type { BusinessProfile } from '../lib/data'

interface SettingsPageProps {
  businessProfile?: BusinessProfile
  profile?: BusinessProfile
  onUpdateProfile?: (profile: BusinessProfile) => void
  onSaveProfile?: (profile: BusinessProfile) => void
  setBusinessProfile?: (profile: BusinessProfile) => void
  setProfile?: (profile: BusinessProfile) => void
  menuProducts?: any[]
  inventory?: any[]
  invoices?: any[]
  orders?: any[]
  tables?: any[]
  staff?: any[]
  onRestoreBackup?: (backupData: any, type: 'full' | 'menu' | 'inventory' | 'invoices') => void
  [key: string]: any
}

const defaultProfile: BusinessProfile = {
  companyName: 'Cheese Bar',
  restaurantType: 'Fast Food & Pizza Bar',
  phone: '091-3092236 / 0370-9140408',
  address: 'Arbab Complex, in front of ICMS School, Warsak Road, Peshawar',
  currency: 'PKR',
  logo: '',
  ownerName: 'Admin',
  staffPin: '1234',
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPLETE OFFICIAL CHEESE BAR DATASET (MENU, DEALS, EXTRAS, INVENTORY & RECIPES)
// ─────────────────────────────────────────────────────────────────────────────
export const CHEESE_BAR_SAMPLE_DATASET = {
  version: '3.0.0',
  exportDate: new Date().toISOString(),
  type: 'full',
  restaurantProfile: {
    name: 'Cheese Bar',
    companyName: 'Cheese Bar',
    phone: '091-3092236 / 0370-9140408',
    address: 'Arbab Complex, in front of ICMS School, Warsak Road, Peshawar',
    currency: 'PKR',
    restaurantType: 'Fast Food & Pizza Bar',
    ownerName: 'Admin',
    tagline: 'Your Double Delight Destination — Where Pizzas Meet Burgers',
  },
  tables: [
    'Dine-In 1',
    'Dine-In 2',
    'Dine-In 3',
    'Dine-In 4',
    'Family Hall 1',
    'Family Hall 2',
    'Pickup',
    'Delivery',
  ],
  inventory: [
    { id: 'INV-DOUGH-S', name: 'Pizza Dough (Small)', category: 'Bakery', currentStock: 150, minStock: 30, costPerUnit: 60, unit: 'pcs', supplier: 'In-House Bakery' },
    { id: 'INV-DOUGH-M', name: 'Pizza Dough (Medium)', category: 'Bakery', currentStock: 120, minStock: 25, costPerUnit: 100, unit: 'pcs', supplier: 'In-House Bakery' },
    { id: 'INV-DOUGH-L', name: 'Pizza Dough (Large)', category: 'Bakery', currentStock: 100, minStock: 20, costPerUnit: 150, unit: 'pcs', supplier: 'In-House Bakery' },
    { id: 'INV-DOUGH-XL', name: 'Pizza Dough (XL)', category: 'Bakery', currentStock: 80, minStock: 15, costPerUnit: 200, unit: 'pcs', supplier: 'In-House Bakery' },
    { id: 'INV-MOZZ', name: 'Mozzarella Shredded Cheese', category: 'Dairy', currentStock: 45, minStock: 10, costPerUnit: 1400, unit: 'kg', supplier: 'Metro Dairy' },
    { id: 'INV-CHICK-TIKKA', name: 'Marinated Tikka Chicken', category: 'Poultry', currentStock: 35, minStock: 8, costPerUnit: 950, unit: 'kg', supplier: 'KPK Poultry' },
    { id: 'INV-CHICK-FAJITA', name: 'Fajita Seasoned Chicken', category: 'Poultry', currentStock: 30, minStock: 8, costPerUnit: 980, unit: 'kg', supplier: 'KPK Poultry' },
    { id: 'INV-CHICK-BIHARI', name: 'Bihari Kabab Chunks', category: 'Meat', currentStock: 25, minStock: 5, costPerUnit: 1100, unit: 'kg', supplier: 'KPK Poultry' },
    { id: 'INV-PEPPERONI', name: 'Beef Pepperoni Slices', category: 'Meat', currentStock: 15, minStock: 4, costPerUnit: 1600, unit: 'kg', supplier: 'Al-Safa Foods' },
    { id: 'INV-BEEF-PATTY', name: 'Beef Burger Patty (150g)', category: 'Meat', currentStock: 90, minStock: 20, costPerUnit: 190, unit: 'pcs', supplier: 'Prime Meat Co' },
    { id: 'INV-ZINGER-PATTY', name: 'Crispy Zinger Chicken Fillet', category: 'Poultry', currentStock: 140, minStock: 30, costPerUnit: 160, unit: 'pcs', supplier: 'KPK Poultry' },
    { id: 'INV-CRUNCHY-PATTY', name: 'Crunchy Chicken Patty', category: 'Poultry', currentStock: 110, minStock: 25, costPerUnit: 110, unit: 'pcs', supplier: 'KPK Poultry' },
    { id: 'INV-BUN', name: 'Sesame Burger Buns', category: 'Bakery', currentStock: 250, minStock: 50, costPerUnit: 35, unit: 'pcs', supplier: 'Dawn Bread' },
    { id: 'INV-PARATHA', name: 'Paratha Roll Dough', category: 'Bakery', currentStock: 180, minStock: 40, costPerUnit: 40, unit: 'pcs', supplier: 'In-House Bakery' },
    { id: 'INV-FRIES-FROZEN', name: 'Potato Fries (Cut)', category: 'Produce', currentStock: 80, minStock: 20, costPerUnit: 320, unit: 'kg', supplier: 'Farm Fresh' },
    { id: 'INV-SAUCE-GARLIC', name: 'Garlic Mayo Sauce', category: 'Sauces', currentStock: 30, minStock: 6, costPerUnit: 450, unit: 'L', supplier: 'National Foods' },
    { id: 'INV-SAUCE-BBQ', name: 'BBQ Mustard Sauce', category: 'Sauces', currentStock: 25, minStock: 5, costPerUnit: 520, unit: 'L', supplier: 'National Foods' },
    { id: 'INV-SAUCE-PIZZA', name: 'Secret Pizza Sauce', category: 'Sauces', currentStock: 40, minStock: 10, costPerUnit: 380, unit: 'L', supplier: 'In-House Prep' },
    { id: 'INV-JALAPENOS', name: 'Pickled Jalapenos', category: 'Produce', currentStock: 18, minStock: 5, costPerUnit: 580, unit: 'kg', supplier: 'Metro Wholesale' },
    { id: 'INV-CHEESE-SLICE', name: 'Processed Cheddar Slices', category: 'Dairy', currentStock: 300, minStock: 50, costPerUnit: 25, unit: 'pcs', supplier: 'Adams Cheese' },
    { id: 'INV-WINGS', name: 'Chicken Wings Raw', category: 'Poultry', currentStock: 50, minStock: 12, costPerUnit: 550, unit: 'kg', supplier: 'KPK Poultry' },
    { id: 'INV-NUGGETS', name: 'Frozen Crispy Nuggets', category: 'Poultry', currentStock: 400, minStock: 80, costPerUnit: 22, unit: 'pcs', supplier: 'K&Ns' },
    { id: 'INV-DRINK-REG', name: 'Soft Drink (Regular Glass/Can)', category: 'Beverages', currentStock: 350, minStock: 60, costPerUnit: 45, unit: 'pcs', supplier: 'Pepsi Bottlers' },
    { id: 'INV-DRINK-1LTR', name: 'Soft Drink (1 Liter Pet)', category: 'Beverages', currentStock: 120, minStock: 30, costPerUnit: 95, unit: 'pcs', supplier: 'Pepsi Bottlers' },
    { id: 'INV-DRINK-15LTR', name: 'Soft Drink (1.5 Liter Pet)', category: 'Beverages', currentStock: 100, minStock: 25, costPerUnit: 130, unit: 'pcs', supplier: 'Pepsi Bottlers' },
    { id: 'INV-BOX-PIZZA', name: 'Pizza Takeaway Box', category: 'Packaging', currentStock: 500, minStock: 100, costPerUnit: 30, unit: 'pcs', supplier: 'Peshawar Pack' },
  ],
  menuProducts: [
    // ── PIZZA BAR ──────────────────────────────────────────────────────────
    {
      id: 101,
      name: 'Special Bihari Kabab Pizza',
      category: 'Pizza Bar',
      basePrice: 1150,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'M', name: 'Medium', price: 1150, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1550, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1850, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-CHICK-BIHARI', quantity: 0.12, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-PIZZA', quantity: 0.05, unit: 'L' },
      ],
    },
    {
      id: 102,
      name: 'Cheese Bar Special Pizza',
      category: 'Pizza Bar',
      basePrice: 550,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 550, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 900, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1300, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1600, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.1, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-PIZZA', quantity: 0.05, unit: 'L' },
      ],
    },
    {
      id: 103,
      name: 'Creamy Melt Pizza',
      category: 'Pizza Bar',
      basePrice: 550,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 550, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 900, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1300, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1600, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.22, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.1, unit: 'kg' },
      ],
    },
    {
      id: 104,
      name: 'Crown Pizza',
      category: 'Pizza Bar',
      basePrice: 1100,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'M', name: 'Medium', price: 1100, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1500, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1800, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.12, unit: 'kg' },
      ],
    },
    {
      id: 105,
      name: 'Chicken Supreme Pizza',
      category: 'Pizza Bar',
      basePrice: 500,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 500, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 850, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1250, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1550, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.16, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.08, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.08, unit: 'kg' },
      ],
    },
    {
      id: 106,
      name: 'BBQ Mustard Pizza',
      category: 'Pizza Bar',
      basePrice: 500,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 500, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 850, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1300, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1550, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.16, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.1, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-BBQ', quantity: 0.04, unit: 'L' },
      ],
    },
    {
      id: 107,
      name: 'Chicken Tikka Pizza',
      category: 'Pizza Bar',
      basePrice: 450,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 450, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 800, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1200, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1500, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.12, unit: 'kg' },
      ],
    },
    {
      id: 108,
      name: 'Chicken Fajita Pizza',
      category: 'Pizza Bar',
      basePrice: 450,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 450, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 800, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1200, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1500, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.12, unit: 'kg' },
      ],
    },
    {
      id: 109,
      name: 'Pepperoni Pizza',
      category: 'Pizza Bar',
      basePrice: 450,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 450, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 800, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1200, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1500, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-PEPPERONI', quantity: 0.1, unit: 'kg' },
      ],
    },
    {
      id: 110,
      name: 'XL 2 Flavor Pizza',
      category: 'Pizza Bar',
      basePrice: 1350,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'L', name: 'Large', price: 1350, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1700, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-XL', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.25, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.1, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.1, unit: 'kg' },
      ],
    },
    {
      id: 111,
      name: 'XL 4 Flavor Pizza',
      category: 'Pizza Bar',
      basePrice: 1350,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'L', name: 'Large', price: 1350, recipeMultiplier: 1.5 },
        { id: 'XL', name: 'XL', price: 1700, recipeMultiplier: 2 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-XL', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.28, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.08, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.08, unit: 'kg' },
        { ingredientId: 'INV-CHICK-BIHARI', quantity: 0.08, unit: 'kg' },
      ],
    },

    // ── BURGERS ────────────────────────────────────────────────────────────
    {
      id: 201,
      name: 'Zinger Spicer',
      category: 'Burgers',
      basePrice: 480,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.02, unit: 'L' },
        { ingredientId: 'INV-JALAPENOS', quantity: 0.015, unit: 'kg' },
      ],
    },
    {
      id: 202,
      name: 'Zinger Burger',
      category: 'Burgers',
      basePrice: 380,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.02, unit: 'L' },
      ],
    },
    {
      id: 203,
      name: 'Crunchy Burger',
      category: 'Burgers',
      basePrice: 280,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.015, unit: 'L' },
      ],
    },
    {
      id: 204,
      name: 'Grilled Chicken Burger',
      category: 'Burgers',
      basePrice: 480,
      itemType: 'dish',
      preparationStation: 'grill',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.12, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-BBQ', quantity: 0.02, unit: 'L' },
      ],
    },
    {
      id: 205,
      name: 'Chicken Mega Bar',
      category: 'Burgers',
      basePrice: 650,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 2, unit: 'pcs' },
      ],
    },
    {
      id: 206,
      name: 'Chicken Tower Burger',
      category: 'Burgers',
      basePrice: 600,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.08, unit: 'kg' },
      ],
    },
    {
      id: 207,
      name: 'Kids Crispy Burger',
      category: 'Burgers',
      basePrice: 250,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 208,
      name: 'Beef Burger',
      category: 'Burgers',
      basePrice: 550,
      itemType: 'dish',
      preparationStation: 'grill',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BEEF-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 209,
      name: 'Beef Mega Bar',
      category: 'Burgers',
      basePrice: 750,
      itemType: 'dish',
      preparationStation: 'grill',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BEEF-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 2, unit: 'pcs' },
      ],
    },
    {
      id: 210,
      name: 'Mighty Stacker',
      category: 'Burgers',
      basePrice: 680,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 211,
      name: 'Special Burger Chicken / Beef',
      category: 'Burgers',
      basePrice: 650,
      itemType: 'dish',
      preparationStation: 'grill',
      recipe: [
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BEEF-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' },
      ],
    },

    // ── WRAPS & CALZONE ────────────────────────────────────────────────────
    {
      id: 301,
      name: 'Chicken Paratha Roll',
      category: 'Wraps',
      basePrice: 350,
      itemType: 'dish',
      preparationStation: 'kitchen',
      recipe: [
        { ingredientId: 'INV-PARATHA', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.1, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.02, unit: 'L' },
      ],
    },
    {
      id: 302,
      name: 'Zinger Paratha Roll',
      category: 'Wraps',
      basePrice: 350,
      itemType: 'dish',
      preparationStation: 'kitchen',
      recipe: [
        { ingredientId: 'INV-PARATHA', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.02, unit: 'L' },
      ],
    },
    {
      id: 303,
      name: 'Mega Bar Wrap',
      category: 'Wraps',
      basePrice: 450,
      itemType: 'dish',
      preparationStation: 'kitchen',
      recipe: [
        { ingredientId: 'INV-PARATHA', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1.5, unit: 'pcs' },
        { ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 304,
      name: 'Calzone Pizza',
      category: 'Calzone Pizza',
      basePrice: 450,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 450, recipeMultiplier: 0.6 },
        { id: 'M', name: 'Medium', price: 800, recipeMultiplier: 1 },
        { id: 'L', name: 'Large', price: 1200, recipeMultiplier: 1.5 },
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.1, unit: 'kg' },
      ],
    },

    // ── CRISPY BAR, FRIES & DRINKS ─────────────────────────────────────────
    {
      id: 401,
      name: 'Hot Crispy Wings',
      category: 'Crispy Bar',
      basePrice: 300,
      itemType: 'dish',
      preparationStation: 'fryer',
      variants: [
        { id: '5pcs', name: '5 Pieces', price: 300, recipeMultiplier: 1 },
        { id: '10pcs', name: '10 Pieces', price: 600, recipeMultiplier: 2 },
      ],
      recipe: [{ ingredientId: 'INV-WINGS', quantity: 0.25, unit: 'kg' }],
    },
    {
      id: 402,
      name: 'Baked Hot & Spicy Wings',
      category: 'Crispy Bar',
      basePrice: 400,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: '5pcs', name: '5 Pieces', price: 400, recipeMultiplier: 1 },
        { id: '10pcs', name: '10 Pieces', price: 800, recipeMultiplier: 2 },
      ],
      recipe: [{ ingredientId: 'INV-WINGS', quantity: 0.25, unit: 'kg' }],
    },
    {
      id: 403,
      name: 'Crispy Nuggets',
      category: 'Crispy Bar',
      basePrice: 300,
      itemType: 'dish',
      preparationStation: 'fryer',
      variants: [
        { id: '5pcs', name: '5 Pieces', price: 300, recipeMultiplier: 1 },
        { id: '10pcs', name: '10 Pieces', price: 550, recipeMultiplier: 2 },
      ],
      recipe: [{ ingredientId: 'INV-NUGGETS', quantity: 5, unit: 'pcs' }],
    },
    {
      id: 404,
      name: 'Chicken Leg Piece',
      category: 'Crispy Bar',
      basePrice: 230,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [{ ingredientId: 'INV-WINGS', quantity: 0.15, unit: 'kg' }],
    },
    {
      id: 405,
      name: 'Plain Fries',
      category: 'Fries',
      basePrice: 200,
      itemType: 'dish',
      preparationStation: 'fryer',
      variants: [
        { id: 'S', name: 'Small', price: 200, recipeMultiplier: 1 },
        { id: 'M', name: 'Medium', price: 300, recipeMultiplier: 1.6 },
      ],
      recipe: [{ ingredientId: 'INV-FRIES-FROZEN', quantity: 0.2, unit: 'kg' }],
    },
    {
      id: 406,
      name: 'Garlic Mayo Fries',
      category: 'Fries',
      basePrice: 260,
      itemType: 'dish',
      preparationStation: 'fryer',
      variants: [
        { id: 'S', name: 'Small', price: 260, recipeMultiplier: 1 },
        { id: 'M', name: 'Medium', price: 380, recipeMultiplier: 1.6 },
      ],
      recipe: [
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.03, unit: 'L' },
      ],
    },
    {
      id: 407,
      name: 'Loaded Pizza Fries',
      category: 'Fries',
      basePrice: 350,
      itemType: 'dish',
      preparationStation: 'pizza_oven',
      variants: [
        { id: 'S', name: 'Small', price: 350, recipeMultiplier: 1 },
        { id: 'M', name: 'Medium', price: 750, recipeMultiplier: 2.2 },
      ],
      recipe: [
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.25, unit: 'kg' },
        { ingredientId: 'INV-MOZZ', quantity: 0.08, unit: 'kg' },
        { ingredientId: 'INV-CHICK-TIKKA', quantity: 0.06, unit: 'kg' },
      ],
    },
    {
      id: 408,
      name: 'Chicken Chips',
      category: 'Fries',
      basePrice: 420,
      itemType: 'dish',
      preparationStation: 'fryer',
      recipe: [{ ingredientId: 'INV-FRIES-FROZEN', quantity: 0.25, unit: 'kg' }],
    },
    {
      id: 409,
      name: 'Regular Soft Drink',
      category: 'Drinks Bar',
      basePrice: 80,
      itemType: 'dish',
      preparationStation: 'bar',
      recipe: [{ ingredientId: 'INV-DRINK-REG', quantity: 1, unit: 'pcs' }],
    },
    {
      id: 410,
      name: 'Soft Drink (1 Liter)',
      category: 'Drinks Bar',
      basePrice: 150,
      itemType: 'dish',
      preparationStation: 'bar',
      recipe: [{ ingredientId: 'INV-DRINK-1LTR', quantity: 1, unit: 'pcs' }],
    },
    {
      id: 411,
      name: 'Soft Drink (1.5 Liter)',
      category: 'Drinks Bar',
      basePrice: 200,
      itemType: 'dish',
      preparationStation: 'bar',
      recipe: [{ ingredientId: 'INV-DRINK-15LTR', quantity: 1, unit: 'pcs' }],
    },

    // ── EXTRAS & ADD-ONS ───────────────────────────────────────────────────
    {
      id: 501,
      name: 'Cheese Slice',
      category: 'Extras',
      basePrice: 50,
      itemType: 'extra',
      preparationStation: 'kitchen',
      recipe: [{ ingredientId: 'INV-CHEESE-SLICE', quantity: 1, unit: 'pcs' }],
    },
    {
      id: 502,
      name: 'Garlic Mayo Sauce Dip',
      category: 'Extras',
      basePrice: 50,
      itemType: 'extra',
      preparationStation: 'kitchen',
      recipe: [{ ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.04, unit: 'L' }],
    },
    {
      id: 503,
      name: 'BBQ Mustard Sauce Dip',
      category: 'Extras',
      basePrice: 50,
      itemType: 'extra',
      preparationStation: 'kitchen',
      recipe: [{ ingredientId: 'INV-SAUCE-BBQ', quantity: 0.04, unit: 'L' }],
    },
    {
      id: 504,
      name: 'Extra Pickled Jalapenos',
      category: 'Extras',
      basePrice: 50,
      itemType: 'extra',
      preparationStation: 'kitchen',
      recipe: [{ ingredientId: 'INV-JALAPENOS', quantity: 0.03, unit: 'kg' }],
    },
    {
      id: 505,
      name: 'Extra Toppings Chicken / Cheese',
      category: 'Extras',
      basePrice: 50,
      itemType: 'extra',
      preparationStation: 'kitchen',
      variants: [
        { id: 'S', name: 'Small', price: 50, recipeMultiplier: 1 },
        { id: 'M', name: 'Medium', price: 100, recipeMultiplier: 2 },
        { id: 'L', name: 'Large', price: 150, recipeMultiplier: 3 },
        { id: 'XL', name: 'XL', price: 250, recipeMultiplier: 5 },
      ],
      recipe: [{ ingredientId: 'INV-MOZZ', quantity: 0.05, unit: 'kg' }],
    },

    // ── DEALS & COMBOS (ALL 12 OFFICIAL DEALS) ─────────────────────────────
    {
      id: 601,
      name: 'Zingerizza Deal',
      category: 'Deals & Combos',
      basePrice: 1700,
      itemType: 'deal',
      preparationStation: 'kitchen',
      dealItems: [
        '1 Medium Pizza (Tikka/Fajita/Supreme)',
        '2 Zinger Burgers',
        '1 Small Fries',
        '1 Dip Sauce',
        '1 Liter Soft Drink',
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-DRINK-1LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 602,
      name: 'Cheese Bar Family Deal',
      category: 'Deals & Combos',
      basePrice: 2450,
      itemType: 'deal',
      preparationStation: 'kitchen',
      dealItems: [
        '1 Large Pizza',
        '1 Zinger Burger',
        '1 Zinger Spicer',
        '1 Kids Crispy Burger',
        '1 Large Fries',
        '1.5 Liter Soft Drink',
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-L', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.22, unit: 'kg' },
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 3, unit: 'pcs' },
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.35, unit: 'kg' },
        { ingredientId: 'INV-DRINK-15LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 603,
      name: 'Medium Pizza Deal',
      category: 'Deals & Combos',
      basePrice: 1600,
      itemType: 'deal',
      preparationStation: 'pizza_oven',
      dealItems: ['2 Medium Pizzas (Tikka/Fajita/Supreme)', '1.5 Liter Soft Drink'],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.3, unit: 'kg' },
        { ingredientId: 'INV-DRINK-15LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 604,
      name: 'Two Large Pizza Deal',
      category: 'Deals & Combos',
      basePrice: 2300,
      itemType: 'deal',
      preparationStation: 'pizza_oven',
      dealItems: ['2 Large Pizzas', '1.5 Liter Soft Drink'],
      recipe: [
        { ingredientId: 'INV-DOUGH-L', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.44, unit: 'kg' },
        { ingredientId: 'INV-DRINK-15LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 605,
      name: 'Three Large Pizza Deal',
      category: 'Deals & Combos',
      basePrice: 3200,
      itemType: 'deal',
      preparationStation: 'pizza_oven',
      dealItems: ['3 Large Pizzas', '1.5 Liter Soft Drink'],
      recipe: [
        { ingredientId: 'INV-DOUGH-L', quantity: 3, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.65, unit: 'kg' },
        { ingredientId: 'INV-DRINK-15LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 606,
      name: 'Grill Deal',
      category: 'Deals & Combos',
      basePrice: 1600,
      itemType: 'deal',
      preparationStation: 'kitchen',
      dealItems: [
        '2 Grilled Chicken Burgers',
        '1 Medium Pizza',
        '1 Liter Soft Drink',
      ],
      recipe: [
        { ingredientId: 'INV-DOUGH-M', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-CHICK-FAJITA', quantity: 0.24, unit: 'kg' },
        { ingredientId: 'INV-BUN', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-DRINK-1LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 607,
      name: 'Crunchy Deal',
      category: 'Deals & Combos',
      basePrice: 1000,
      itemType: 'deal',
      preparationStation: 'kitchen',
      dealItems: ['1 Small Pizza', '2 Crunchy Burgers', '2 Regular Soft Drinks'],
      recipe: [
        { ingredientId: 'INV-DOUGH-S', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-MOZZ', quantity: 0.1, unit: 'kg' },
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 2, unit: 'pcs' },
        { ingredientId: 'INV-DRINK-REG', quantity: 2, unit: 'pcs' },
      ],
    },
    {
      id: 608,
      name: 'Crunchy Treat',
      category: 'Deals & Combos',
      basePrice: 1000,
      itemType: 'deal',
      preparationStation: 'fryer',
      dealItems: ['4 Crunchy Burgers', '1 Liter Soft Drink'],
      recipe: [
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 4, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 4, unit: 'pcs' },
        { ingredientId: 'INV-DRINK-1LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 609,
      name: 'Zinger Deal',
      category: 'Deals & Combos',
      basePrice: 1000,
      itemType: 'deal',
      preparationStation: 'fryer',
      dealItems: ['3 Zinger Burgers', '1 Liter Soft Drink'],
      recipe: [
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 3, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 3, unit: 'pcs' },
        { ingredientId: 'INV-DRINK-1LTR', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 610,
      name: 'Kids Crispy Deal',
      category: 'Deals & Combos',
      basePrice: 400,
      itemType: 'deal',
      preparationStation: 'fryer',
      dealItems: ['1 Kids Crispy Burger', '3 Piece Nuggets', '1 Regular Drink'],
      recipe: [
        { ingredientId: 'INV-CRUNCHY-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-NUGGETS', quantity: 3, unit: 'pcs' },
        { ingredientId: 'INV-DRINK-REG', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 611,
      name: 'Combo Deal',
      category: 'Deals & Combos',
      basePrice: 800,
      itemType: 'deal',
      preparationStation: 'fryer',
      dealItems: [
        '1 Zinger Burger',
        '1 Chicken Leg Piece',
        '1 Small Fries',
        '1 Regular Drink',
      ],
      recipe: [
        { ingredientId: 'INV-ZINGER-PATTY', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-BUN', quantity: 1, unit: 'pcs' },
        { ingredientId: 'INV-WINGS', quantity: 0.15, unit: 'kg' },
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-DRINK-REG', quantity: 1, unit: 'pcs' },
      ],
    },
    {
      id: 612,
      name: 'Crispy Chicken Deal',
      category: 'Deals & Combos',
      basePrice: 600,
      itemType: 'deal',
      preparationStation: 'fryer',
      dealItems: [
        '2 Chicken Leg Pieces',
        '1 Garlic Mayo Dip',
        'Small Fries',
        '1 Regular Drink',
      ],
      recipe: [
        { ingredientId: 'INV-WINGS', quantity: 0.3, unit: 'kg' },
        { ingredientId: 'INV-SAUCE-GARLIC', quantity: 0.04, unit: 'L' },
        { ingredientId: 'INV-FRIES-FROZEN', quantity: 0.2, unit: 'kg' },
        { ingredientId: 'INV-DRINK-REG', quantity: 1, unit: 'pcs' },
      ],
    },
  ],
}

export function SettingsPage(props: SettingsPageProps) {
  const {
    businessProfile,
    profile,
    onUpdateProfile,
    onSaveProfile,
    setBusinessProfile,
    setProfile,
    menuProducts = [],
    inventory = [],
    invoices = [],
    orders = [],
    tables = [],
    staff = [],
    onRestoreBackup,
  } = props

  const [activeTab, setActiveTab] = useState<'profile' | 'backup_restore'>('backup_restore')
  const [formData, setFormData] = useState<BusinessProfile>(() => {
    const initial = businessProfile || profile || {}
    return {
      ...defaultProfile,
      ...initial,
    }
  })

  const [savedSuccess, setSavedSuccess] = useState(false)
  const [backupType, setBackupType] = useState<'full' | 'menu' | 'inventory' | 'invoices'>('full')
  const [restoreFile, setRestoreFile] = useState<File | null>(null)
  const [restorePreview, setRestorePreview] = useState<any>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restoreSuccess, setRestoreSuccess] = useState(false)
  const [storageUsed, setStorageUsed] = useState('0 KB')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const notifyProfileUpdate = (updated: BusinessProfile) => {
    const updateFn = onUpdateProfile || onSaveProfile || setBusinessProfile || setProfile
    if (typeof updateFn === 'function') {
      try {
        updateFn(updated)
      } catch (err) {
        console.warn('Parent profile update callback failed:', err)
      }
    }
    try {
      localStorage.setItem('phoenix_profile', JSON.stringify(updated))
      localStorage.setItem('phoenix_business_profile', JSON.stringify(updated))
      window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { type: 'profile' } }))
    } catch (e) {
      console.warn('Failed to save profile to localStorage:', e)
    }
  }

  useEffect(() => {
    const incoming = businessProfile || profile
    if (incoming) {
      setFormData((prev) => ({
        ...defaultProfile,
        ...prev,
        ...incoming,
      }))
    }
  }, [businessProfile, profile])

  useEffect(() => {
    try {
      let totalBytes = 0
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key) {
          const val = localStorage.getItem(key) || ''
          totalBytes += (val.length + key.length) * 2
        }
      }
      setStorageUsed(`${(totalBytes / 1024).toFixed(1)} KB`)
    } catch {
      setStorageUsed('N/A')
    }
  }, [menuProducts, inventory, invoices])

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    notifyProfileUpdate(formData)
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 3000)
  }

  // 1-Click Load Full Official Dataset
  const handleLoadOfficialStarter = () => {
    if (
      !confirm(
        'Load the full Cheese Bar official dataset?\nThis will configure all Pizzas, Burgers, Deals, Extras, Stock Inventory & Mappings.'
      )
    ) {
      return
    }

    try {
      localStorage.setItem('phoenix_profile', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.restaurantProfile))
      localStorage.setItem('phoenix_business_profile', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.restaurantProfile))
      localStorage.setItem('phoenix_menu_products', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.menuProducts))
      localStorage.setItem('phoenix_menu', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.menuProducts))
      localStorage.setItem('phoenix_inventory', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.inventory))
      localStorage.setItem('phoenix_inventory_items', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.inventory))
      localStorage.setItem('phoenix_tables', JSON.stringify(CHEESE_BAR_SAMPLE_DATASET.tables))
      localStorage.setItem('phoenix_onboarded', 'true')

      window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { type: 'all' } }))
      window.dispatchEvent(new Event('storage'))

      setRestoreSuccess(true)
      setTimeout(() => {
        window.location.reload()
      }, 1000)
    } catch (e: any) {
      alert('Failed to load dataset: ' + e.message)
    }
  }

  // Export Sample Template JSON
  const handleDownloadSampleJson = () => {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(CHEESE_BAR_SAMPLE_DATASET, null, 2)
    )}`
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', jsonString)
    downloadAnchor.setAttribute('download', `cheese_bar_sample_catalog_v3.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  // Generate selective or full JSON backup
  const handleDownloadBackup = () => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const companyClean = (formData.companyName || 'phoenix_restaurant').toLowerCase().replace(/\s+/g, '_')

    let exportData: any = {
      version: '3.0.0',
      exportDate: new Date().toISOString(),
      type: backupType,
      restaurantProfile: {
        name: formData.companyName || 'Cheese Bar',
        phone: formData.phone || '',
        address: formData.address || '',
        currency: formData.currency || 'PKR',
        restaurantType: formData.restaurantType || 'Fast Food',
        ownerName: formData.ownerName || 'Admin',
      },
    }

    let filename = `phoenix_${companyClean}_${backupType}_${timestamp}.json`

    if (backupType === 'full') {
      exportData = {
        ...exportData,
        menuProducts,
        inventory,
        invoices,
        orders,
        tables,
        staff,
      }
    } else if (backupType === 'menu') {
      exportData = {
        ...exportData,
        menuProducts,
      }
    } else if (backupType === 'inventory') {
      exportData = {
        ...exportData,
        inventory,
      }
    } else if (backupType === 'invoices') {
      exportData = {
        ...exportData,
        invoices,
      }
    }

    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(exportData, null, 2))}`
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', jsonString)
    downloadAnchor.setAttribute('download', filename)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  // Parse uploaded JSON file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null)
    setRestoreSuccess(false)
    const file = e.target.files?.[0]
    if (!file) return

    setRestoreFile(file)
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string)
        if (
          !parsed.menuProducts &&
          !parsed.inventory &&
          !parsed.invoices &&
          !parsed.restaurantProfile &&
          !parsed.profile &&
          !Array.isArray(parsed)
        ) {
          throw new Error('Unrecognized format: JSON must contain menuProducts, inventory, or profile.')
        }
        setRestorePreview(parsed)
      } catch (err: any) {
        setRestoreError(err.message || 'Invalid JSON format')
        setRestorePreview(null)
      }
    }
    reader.readAsText(file)
  }

  // Execute restore safely
  const handleConfirmRestore = () => {
    if (!restorePreview) return

    try {
      const mode = restorePreview.type || backupType

      // 1. Profile
      if (restorePreview.restaurantProfile || restorePreview.profile) {
        const prof = restorePreview.restaurantProfile || restorePreview.profile
        const updated: BusinessProfile = {
          ...formData,
          companyName: prof.name || prof.companyName || formData.companyName || 'Cheese Bar',
          phone: prof.phone || prof.whatsapp || formData.phone || '',
          address: [prof.address, prof.city].filter(Boolean).join(', ') || formData.address || '',
          currency: prof.currency || formData.currency || 'PKR',
          restaurantType: prof.restaurantType || formData.restaurantType || 'Fast Food',
        }
        setFormData(updated)
        notifyProfileUpdate(updated)
      }

      // 2. Direct hydration to localStorage
      if (restorePreview.menuProducts && (mode === 'full' || mode === 'menu')) {
        localStorage.setItem('phoenix_menu_products', JSON.stringify(restorePreview.menuProducts))
        localStorage.setItem('phoenix_menu', JSON.stringify(restorePreview.menuProducts))
      }
      if (restorePreview.inventory && (mode === 'full' || mode === 'inventory')) {
        localStorage.setItem('phoenix_inventory', JSON.stringify(restorePreview.inventory))
        localStorage.setItem('phoenix_inventory_items', JSON.stringify(restorePreview.inventory))
      }
      if (restorePreview.invoices && (mode === 'full' || mode === 'invoices')) {
        localStorage.setItem('phoenix_invoices', JSON.stringify(restorePreview.invoices))
      }
      if (restorePreview.tables && mode === 'full') {
        localStorage.setItem('phoenix_tables', JSON.stringify(restorePreview.tables))
      }

      // 3. Parent callback
      if (typeof onRestoreBackup === 'function') {
        onRestoreBackup(restorePreview, mode)
      }

      // 4. Global events
      window.dispatchEvent(new CustomEvent('phoenix:database-updated', { detail: { type: mode } }))
      window.dispatchEvent(new Event('storage'))

      setRestoreSuccess(true)
      setTimeout(() => {
        setRestoreSuccess(false)
        setRestorePreview(null)
        setRestoreFile(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        window.location.reload()
      }, 1200)
    } catch (err: any) {
      setRestoreError('Failed to restore dataset: ' + (err.message || String(err)))
    }
  }

  return (
    <div className="flex h-full flex-col bg-[#f4f7f5] text-[#172624]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dce5e1] bg-white px-8 py-5 shadow-sm">
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#172624]">Company Settings &amp; Backup</h1>
          <p className="mt-0.5 text-xs text-[#61766f]">
            Manage restaurant business identity, tax rates, receipt branding, and JSON backups.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-[#eef3f0] p-1.5">
          <button
            onClick={() => setActiveTab('profile')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === 'profile' ? 'bg-[#173b35] text-white shadow-sm' : 'text-[#5a716a] hover:text-[#172624]'
            }`}
          >
            Restaurant Profile
          </button>
          <button
            onClick={() => setActiveTab('backup_restore')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === 'backup_restore'
                ? 'bg-[#173b35] text-white shadow-sm'
                : 'text-[#5a716a] hover:text-[#172624]'
            }`}
          >
            JSON Backup &amp; Restore
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* TAB 1: PROFILE */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-[#173b35]">
                  Business Identification
                </h2>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">
                      Restaurant / Brand Name
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Building2 size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.companyName || ''}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. Cheese Bar"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Phone / WhatsApp</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <Phone size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.phone || ''}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full bg-transparent text-xs font-semibold text-[#172624] outline-none"
                        placeholder="e.g. 091-3092236 / 0370-9140408"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Full Address</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <MapPin size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.address || ''}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="w-full bg-transparent text-xs font-semibold text-[#172624] outline-none"
                        placeholder="e.g. Arbab Complex, in front of ICMS School, Warsak Road, Peshawar"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Currency Code</label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5">
                      <DollarSign size={16} className="text-[#8ba099]" />
                      <input
                        type="text"
                        value={formData.currency || 'PKR'}
                        onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                        className="w-full bg-transparent text-xs font-bold text-[#172624] outline-none"
                        placeholder="e.g. PKR, USD, EUR"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#536c65]">Restaurant Format</label>
                    <select
                      value={formData.restaurantType || 'Fast Food & Pizza Bar'}
                      onChange={(e) => setFormData({ ...formData, restaurantType: e.target.value })}
                      className="w-full rounded-xl border border-[#dce5e1] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none"
                    >
                      <option>Fast Food &amp; Pizza Bar</option>
                      <option>Cafe</option>
                      <option>Full-service Restaurant</option>
                      <option>Cloud Kitchen</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                {savedSuccess ? (
                  <span className="flex items-center gap-2 text-xs font-bold text-[#2e8a5b]">
                    <Check size={16} /> Changes saved successfully!
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-xl bg-[#f36b2b] px-6 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#de5c1f]"
                >
                  <Save size={15} /> Save Business Profile
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: BACKUP & RESTORE */}
          {activeTab === 'backup_restore' && (
            <div className="space-y-6">
              {/* Storage Stats Banner */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Menu Items &amp; Deals</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{menuProducts.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Inventory Ingredients</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{inventory.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">Archived Invoices</p>
                  <p className="mt-1 text-2xl font-black text-[#172624]">{invoices.length}</p>
                </div>
                <div className="rounded-2xl border border-[#dce5e1] bg-white p-4">
                  <p className="text-[10px] font-bold uppercase text-[#738882]">DB Storage Used</p>
                  <p className="mt-1 text-2xl font-black text-[#173b35]">{storageUsed}</p>
                </div>
              </div>

              {/* 🌟 1-Click Cheese Bar Demo Catalog Loader */}
              <div className="rounded-2xl border-2 border-[#fcdcd0] bg-gradient-to-r from-[#fff8f5] to-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="rounded-md bg-[#f36b2b] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                      Official Starter Dataset
                    </span>
                    <h3 className="mt-1 text-base font-black text-[#172624]">
                      Cheese Bar Official Menu, Combos &amp; Inventory
                    </h3>
                    <p className="mt-0.5 text-xs text-[#61766f]">
                      Includes 12 Pizza flavors (S/M/L/XL), 11 Burgers, 12 Combo Deals (Zingerizza, Family, etc.), Extras bar, raw ingredients, and recipe deductions.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadSampleJson}
                      className="flex items-center gap-1.5 rounded-xl border border-[#dce5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#173b35] shadow-sm hover:bg-[#f0f4f2]"
                    >
                      <Download size={14} className="text-[#2b72a3]" /> Download Starter JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadOfficialStarter}
                      className="flex items-center gap-1.5 rounded-xl bg-[#f36b2b] px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#de5c1f]"
                    >
                      <Sparkles size={15} /> Load Cheese Bar Dataset
                    </button>
                  </div>
                </div>
              </div>

              {/* Export Panel */}
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#173b35]">
                      Export Custom JSON Backup
                    </h2>
                    <p className="text-xs text-[#61766f]">
                      Download a structured JSON file of your current live database.
                    </p>
                  </div>
                  <Database size={20} className="text-[#f36b2b]" />
                </div>

                <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { id: 'full', label: 'Full System Backup', icon: HardDrive, desc: 'Menu, Stock, Invoices, Settings' },
                    { id: 'menu', label: 'Menu & Deals Only', icon: UtensilsCrossed, desc: 'Categories, variants, combos' },
                    { id: 'inventory', label: 'Inventory Only', icon: Layers, desc: 'Ingredients, units, purchase cost' },
                    { id: 'invoices', label: 'Invoices Only', icon: Receipt, desc: 'Past receipts & tender logs' },
                  ].map((opt) => {
                    const Icon = opt.icon
                    const isSelected = backupType === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBackupType(opt.id as any)}
                        className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[#f36b2b] bg-[#fff8f5] shadow-sm'
                            : 'border-[#dce5e1] bg-[#fcfdfd] hover:border-[#adc1ba]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Icon size={16} className={isSelected ? 'text-[#f36b2b]' : 'text-[#61766f]'} />
                          {isSelected && <Check size={14} className="text-[#f36b2b]" />}
                        </div>
                        <p className="mt-2 text-xs font-black text-[#172624]">{opt.label}</p>
                        <p className="mt-0.5 text-[9px] text-[#718780]">{opt.desc}</p>
                      </button>
                    )
                  })}
                </div>

                <button
                  onClick={handleDownloadBackup}
                  className="flex items-center gap-2 rounded-xl bg-[#173b35] px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[#102b26]"
                >
                  <Download size={14} /> Download {backupType.toUpperCase()} JSON Backup
                </button>
              </div>

              {/* Import Panel */}
              <div className="rounded-2xl border border-[#dce5e1] bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#173b35]">
                      Restore / Import JSON File
                    </h2>
                    <p className="text-xs text-[#61766f]">
                      Upload a Phoenix JSON database or package slice.
                    </p>
                  </div>
                  <Upload size={20} className="text-[#329062]" />
                </div>

                <div className="rounded-xl border border-dashed border-[#ccdcd5] bg-[#f8faf9] p-5 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#dce5e1] bg-white px-4 py-2 text-xs font-bold text-[#172624] shadow-sm hover:bg-[#f0f4f2]"
                  >
                    <Upload size={14} className="text-[#f36b2b]" /> Choose JSON File
                  </button>
                  <p className="mt-2 text-[10px] text-[#788e87]">
                    {restoreFile
                      ? `Selected: ${restoreFile.name}`
                      : 'Supports full backups, menu-only packages, or inventory files.'}
                  </p>
                </div>

                {restoreError && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f2c2b6] bg-[#fff5f2] p-3 text-xs font-bold text-[#c24621]">
                    <AlertTriangle size={16} />
                    <span>{restoreError}</span>
                  </div>
                )}

                {restorePreview && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#d6e5de] bg-[#f2f8f5] p-4 text-xs">
                    <p className="font-black text-[#173b35]">JSON Package Summary:</p>
                    <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Restaurant:</span>
                        <p className="font-bold text-[#172624]">
                          {restorePreview.restaurantProfile?.name ||
                            restorePreview.profile?.companyName ||
                            'N/A'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Menu Items &amp; Deals:</span>
                        <p className="font-bold text-[#172624]">
                          {restorePreview.menuProducts?.length || restorePreview.menu?.length || 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Inventory Items:</span>
                        <p className="font-bold text-[#172624]">
                          {restorePreview.inventory?.length || 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#dce5e1] bg-white p-2">
                        <span className="text-[#6d847d]">Invoices:</span>
                        <p className="font-bold text-[#172624]">{restorePreview.invoices?.length || 0}</p>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        onClick={handleConfirmRestore}
                        className="flex items-center gap-2 rounded-xl bg-[#2e8a5b] px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-[#247049]"
                      >
                        <Check size={14} /> Confirm &amp; Restore Data
                      </button>
                    </div>
                  </div>
                )}

                {restoreSuccess && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#b2e2ca] bg-[#eafaf1] p-3 text-xs font-bold text-[#237048]">
                    <Check size={16} /> Database restored successfully! Reloading components...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default SettingsPage