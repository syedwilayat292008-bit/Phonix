import type { LucideIcon } from 'lucide-react'
import {
  Beef, CakeSlice, ChefHat, Coffee, CookingPot, Croissant, CupSoda,
  Dessert, Drumstick, EggFried, IceCreamBowl, Pizza, Salad, Sandwich,
  Soup, UtensilsCrossed
} from 'lucide-react'

const iconMap: Record<string, LucideIcon> = {
  Mains: CookingPot,
  Pizza,
  Bowls: Soup,
  Drinks: CupSoda,
  Beverages: CupSoda,
  Desserts: CakeSlice,
  Sides: UtensilsCrossed,
  Breakfast: EggFried,
  Bakery: Croissant,
  Combo: Sandwich,
  Grill: Beef,
  Fryer: Drumstick,
  Barista: Coffee,
  'Cold Prep': Salad,
  Dessert,
  IceCream: IceCreamBowl,
}

export function MenuIcon({
  category,
  station,
  size = 24,
  className = '',
}: {
  category?: string
  station?: string
  size?: number
  className?: string
}) {
  const Icon = iconMap[category || ''] || iconMap[station || ''] || ChefHat
  return <Icon size={size} strokeWidth={1.8} className={className} />
}