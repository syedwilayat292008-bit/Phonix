import React, { useState, useEffect } from 'react'
import {
  X,
  Plus,
  Trash2,
  ChefHat,
  UtensilsCrossed,
  Flame,
  Layers,
  Sparkles,
  Save,
  Check,
  AlertCircle,
} from 'lucide-react'

export interface MenuItemVariant {
  id: string
  name: string
  price: number
}

export interface RecipeIngredient {
  ingredientId: string
  quantity: number
  unit: string
}

export interface MenuItem {
  id: string
  name: string
  category: string
  basePrice: number
  taxRate?: number
  preparationStation?: 'oven' | 'grill' | 'fryer' | 'bar' | 'kitchen' | 'pantry'
  description?: string
  variants?: MenuItemVariant[]
  recipe?: RecipeIngredient[]
}

interface MenuItemModalProps {
  isOpen: boolean
  product?: MenuItem | null
  inventory?: any[]
  categories?: string[]
  onSave: (product: MenuItem) => void
  onClose: () => void
}

const defaultCategories = ['Pizza Bar', 'Burgers', 'Wraps', 'Calzone Pizza', 'Crispy Bar', 'Fries', 'Drinks Bar', 'Extras', 'Deals']
const preparationStations = ['oven', 'grill', 'fryer', 'bar', 'kitchen', 'pantry'] as const

export function MenuItemModal({
  isOpen,
  product,
  inventory = [],
  categories = defaultCategories,
  onSave,
  onClose,
}: MenuItemModalProps) {
  if (!isOpen) return null

  const [name, setName] = useState('')
  const [category, setCategory] = useState(categories[0] || 'Pizza Bar')
  const [basePrice, setBasePrice] = useState<number>(0)
  const [preparationStation, setPreparationStation] = useState<'oven' | 'grill' | 'fryer' | 'bar' | 'kitchen' | 'pantry'>('kitchen')
  const [description, setDescription] = useState('')
  const [variants, setVariants] = useState<MenuItemVariant[]>([])
  const [recipe, setRecipe] = useState<RecipeIngredient[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (product) {
      setName(product.name || '')
      setCategory(product.category || categories[0] || 'Pizza Bar')
      setBasePrice(product.basePrice || 0)
      setPreparationStation(product.preparationStation || 'kitchen')
      setDescription(product.description || '')
      setVariants(product.variants ? [...product.variants] : [])
      setRecipe(product.recipe ? [...product.recipe] : [])
    } else {
      setName('')
      setCategory(categories[0] || 'Pizza Bar')
      setBasePrice(0)
      setPreparationStation('kitchen')
      setDescription('')
      setVariants([])
      setRecipe([])
    }
    setError('')
  }, [product, categories])

  // Variant Helpers
  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      { id: `VAR-${Date.now()}`, name: 'New Size', price: basePrice || 0 },
    ])
  }

  const updateVariant = (index: number, field: keyof MenuItemVariant, val: any) => {
    setVariants((prev) => {
      const copy = [...prev]
      copy[index] = { ...copy[index], [field]: val }
      return copy
    })
  }

  const removeVariant = (index: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== index))
  }

  // Recipe Ingredient Helpers
  const addRecipeItem = () => {
    if (inventory.length === 0) return
    setRecipe((prev) => [
      ...prev,
      { ingredientId: inventory[0].id, quantity: 1, unit: inventory[0].unit || 'pcs' },
    ])
  }

  const updateRecipeItem = (index: number, field: keyof RecipeIngredient, val: any) => {
    setRecipe((prev) => {
      const copy = [...prev]
      if (field === 'ingredientId') {
        const matched = inventory.find((i) => i.id === val)
        copy[index] = {
          ...copy[index],
          ingredientId: val,
          unit: matched?.unit || copy[index].unit,
        }
      } else {
        copy[index] = { ...copy[index], [field]: val }
      }
      return copy
    })
  }

  const removeRecipeItem = (index: number) => {
    setRecipe((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Please provide a product name')
      return
    }

    if (basePrice < 0) {
      setError('Base price cannot be negative')
      return
    }

    const payload: MenuItem = {
      id: product?.id || `ITEM-${Date.now()}`,
      name: name.trim(),
      category,
      basePrice: Number(basePrice),
      taxRate: 0,
      preparationStation,
      description: description.trim(),
      variants: variants.length > 0 ? variants : undefined,
      recipe: recipe.length > 0 ? recipe : undefined,
    }

    onSave(payload)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[#dce5e1] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#edf1ef] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff0e8] text-[#f36b2b]">
              <UtensilsCrossed size={20} />
            </span>
            <div>
              <h2 className="text-base font-black text-[#172624]">
                {product ? 'Edit Menu Product' : 'Add New Menu Product'}
              </h2>
              <p className="text-[11px] text-[#718780]">Configure sizes, prices, and kitchen inventory recipe mappings.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#7c918b] hover:bg-[#f0f4f2] hover:text-[#172624]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-[#f2c2b6] bg-[#fff5f2] p-3 text-xs font-bold text-[#c24621]">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Fields */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#536c65]">Product Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Special Bihari Kabab Pizza"
                className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none focus:border-[#f36b2b]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#536c65]">Menu Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none focus:border-[#f36b2b]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#536c65]">Base Price</label>
              <input
                type="number"
                min={0}
                value={basePrice}
                onChange={(e) => setBasePrice(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none focus:border-[#f36b2b]"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#536c65]">Kitchen Display Station</label>
              <select
                value={preparationStation}
                onChange={(e) => setPreparationStation(e.target.value as any)}
                className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3.5 py-2.5 text-xs font-bold text-[#172624] outline-none focus:border-[#f36b2b]"
              >
                {preparationStations.map((stn) => (
                  <option key={stn} value={stn}>{stn.toUpperCase()}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#536c65]">Description / Kitchen Notes</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Crust style, toppings combination, dips..."
                className="w-full rounded-xl border border-[#cbdad4] bg-[#fcfdfd] px-3.5 py-2 text-xs font-semibold text-[#172624] outline-none focus:border-[#f36b2b]"
              />
            </div>
          </div>

          {/* Variants / Sizes Section */}
          <div className="rounded-2xl border border-[#dce5e1] bg-[#f8faf9] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-black uppercase text-[#173b35]">Size Variants &amp; Pricing</p>
                <p className="text-[10px] text-[#718780]">Add sizes like Small, Medium, Large, XL with individual price tags.</p>
              </div>
              <button
                type="button"
                onClick={addVariant}
                className="flex items-center gap-1 rounded-lg bg-[#173b35] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:bg-[#102925]"
              >
                <Plus size={13} /> Add Size
              </button>
            </div>

            {variants.length === 0 ? (
              <p className="text-[11px] text-[#8ea29c] italic">No size variants added. Base price will apply.</p>
            ) : (
              <div className="space-y-2">
                {variants.map((v, idx) => (
                  <div key={v.id || idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={v.name}
                      onChange={(e) => updateVariant(idx, 'name', e.target.value)}
                      placeholder="Size Name (e.g. Medium)"
                      className="flex-1 rounded-xl border border-[#dce5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#172624] outline-none"
                    />
                    <input
                      type="number"
                      value={v.price}
                      onChange={(e) => updateVariant(idx, 'price', parseFloat(e.target.value) || 0)}
                      placeholder="Price"
                      className="w-28 rounded-xl border border-[#dce5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#172624] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeVariant(idx)}
                      className="grid h-8 w-8 place-items-center rounded-lg text-[#b84323] hover:bg-[#feebe7]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recipe Ingredients Mapping */}
          <div className="rounded-2xl border border-[#dce5e1] bg-[#f8faf9] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-black uppercase text-[#173b35]">Recipe &amp; Raw Stock Deduction</p>
                <p className="text-[10px] text-[#718780]">Select ingredients deducted from inventory upon order checkout.</p>
              </div>
              <button
                type="button"
                onClick={addRecipeItem}
                disabled={inventory.length === 0}
                className="flex items-center gap-1 rounded-lg bg-[#329062] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:bg-[#277851] disabled:opacity-40"
              >
                <Plus size={13} /> Add Ingredient
              </button>
            </div>

            {recipe.length === 0 ? (
              <p className="text-[11px] text-[#8ea29c] italic">No recipe mapped yet.</p>
            ) : (
              <div className="space-y-2">
                {recipe.map((r, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={r.ingredientId}
                      onChange={(e) => updateRecipeItem(idx, 'ingredientId', e.target.value)}
                      className="flex-1 rounded-xl border border-[#dce5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#172624] outline-none"
                    >
                      {inventory.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.name} ({inv.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.001"
                      min={0.001}
                      value={r.quantity}
                      onChange={(e) => updateRecipeItem(idx, 'quantity', parseFloat(e.target.value) || 0)}
                      className="w-24 rounded-xl border border-[#dce5e1] bg-white px-3 py-1.5 text-xs font-bold text-[#172624] outline-none"
                    />
                    <span className="w-12 text-xs font-bold text-[#627a73]">{r.unit}</span>
                    <button
                      type="button"
                      onClick={() => removeRecipeItem(idx)}
                      className="grid h-8 w-8 place-items-center rounded-lg text-[#b84323] hover:bg-[#feebe7]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Submit */}
          <div className="flex items-center justify-end gap-3 border-t border-[#edf1ef] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-bold text-[#61766f] hover:bg-[#edf2f0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl bg-[#f36b2b] px-6 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#dc581a]"
            >
              <Save size={15} /> Save Menu Product
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default MenuItemModal