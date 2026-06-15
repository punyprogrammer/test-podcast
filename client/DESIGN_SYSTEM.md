# Eagle Studio — Design System Reference

A portable reference for reusing this project's **theme (colors)**, **button**, and **typography** in another project. Stack: Next.js 16 + Tailwind CSS v4 + Radix UI + `class-variance-authority` (shadcn-style).

---

## 1. Brand & Theme

### Brand color
The signature color is **Eagle Red `#cc0000`**, with `#aa0000` as its hover/darker shade. This is used for primary buttons, links, and focus rings.

| Token | Value | Use |
|-------|-------|-----|
| Primary | `#cc0000` | Primary buttons, links, focus ring |
| Primary (hover) | `#aa0000` | Hover state of primary actions |
| Primary foreground | `#ffffff` | Text/icons on primary |
| Destructive | `#dc2626` / `red-600` | Delete / dangerous actions |

### Light & dark theme tokens
The app supports light and dark mode. Dark mode is toggled by adding a `.dark` class to `<html>` (class strategy). Core surface tokens:

| Token | Light | Dark |
|-------|-------|------|
| `--background` | `#ffffff` | `#111827` |
| `--foreground` | `#171717` | `#f9fafb` |
| `--color-card` | `#ffffff` | `#1f2937` |
| `--color-card-foreground` | `#111827` | `#f9fafb` |
| `--color-popover` | `#ffffff` | `#1f2937` |
| `--color-secondary` | `#e5e7eb` | `#374151` |
| `--color-secondary-foreground` | `#111827` | `#f9fafb` |
| `--color-muted` | `#f3f4f6` | `#1f2937` |
| `--color-muted-foreground` | `#6b7280` | `#9ca3af` |
| `--color-accent` | `#f3f4f6` | `#374151` |
| `--color-accent-foreground` | `#111827` | `#f9fafb` |
| `--color-border` | `#e5e7eb` | `#374151` |
| `--color-input` | `#e5e7eb` | `#374151` |
| `--color-ring` | `#cc0000` | `#cc0000` |
| `--color-destructive` | `#dc2626` | `#dc2626` |

> The palette is essentially Tailwind's **gray** scale (`gray-50 … gray-900`) for surfaces + **Eagle Red** for brand accents. If you stay on Tailwind you can reuse these by class name without redefining tokens.

### Theme CSS (Tailwind v4 — paste into `globals.css`)

```css
@import "tailwindcss";
@import "tw-animate-css";

/* Dark mode = .dark class strategy */
@variant dark (&:is(.dark, .dark *));

:root {
  --background: #ffffff;
  --foreground: #171717;
}

.dark {
  --background: #111827;
  --foreground: #f9fafb;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-app-sans), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-app-mono), ui-monospace, monospace;
  --font-heading: var(--font-app-heading), var(--font-app-sans);
}

/* Scoped surface + brand tokens */
:root {
  --color-primary: #cc0000;
  --color-primary-foreground: #ffffff;
  --color-card: #ffffff;
  --color-card-foreground: #111827;
  --color-popover: #ffffff;
  --color-popover-foreground: #111827;
  --color-secondary: #e5e7eb;
  --color-secondary-foreground: #111827;
  --color-muted: #f3f4f6;
  --color-muted-foreground: #6b7280;
  --color-accent: #f3f4f6;
  --color-accent-foreground: #111827;
  --color-destructive: #dc2626;
  --color-border: #e5e7eb;
  --color-input: #e5e7eb;
  --color-ring: #cc0000;
}

.dark {
  --color-card: #1f2937;
  --color-card-foreground: #f9fafb;
  --color-popover: #1f2937;
  --color-popover-foreground: #f9fafb;
  --color-secondary: #374151;
  --color-secondary-foreground: #f9fafb;
  --color-muted: #1f2937;
  --color-muted-foreground: #9ca3af;
  --color-accent: #374151;
  --color-accent-foreground: #f9fafb;
  --color-border: #374151;
  --color-input: #374151;
}
```

---

## 2. Typography

Fonts are loaded via `next/font/google` and exposed as CSS variables, then mapped to Tailwind font families.

| Role | Font | CSS variable | Tailwind family | Notes |
|------|------|--------------|-----------------|-------|
| **Body / UI (sans)** | **Inter** | `--font-app-sans` | `font-sans` | Default body font |
| **Headings** | **Newsreader** | `--font-app-heading` | `font-heading` | Serif; weights 400/500/600/700 |
| **Monospace** | **Geist Mono** | `--font-app-mono` | `font-mono` | Code / numeric |
| Decorative serif | **EB Garamond** | — | loaded via `<link>` | Variable weight 400–800, ital |

Font stacks (fallbacks):
- Sans: `Inter, ui-sans-serif, system-ui, sans-serif`
- Heading: `Newsreader, <sans stack>`
- Mono: `Geist Mono, ui-monospace, monospace`

### Setup (Next.js `app/layout.tsx`)

```tsx
import { Inter, Newsreader, Geist_Mono } from "next/font/google";

const inter = Inter({ variable: "--font-app-sans", subsets: ["latin"] });
const newsreader = Newsreader({
  variable: "--font-app-heading",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});
const geistMono = Geist_Mono({ variable: "--font-app-mono", subsets: ["latin"] });

// In <body>:
// className={`${inter.variable} ${newsreader.variable} ${geistMono.variable} antialiased font-sans`}
```

EB Garamond (optional decorative serif) is loaded in `<head>`:
```html
<link rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400..800;1,400..800&display=swap" />
```

> Not on Next.js? Load these from Google Fonts via `<link>` and set them as the `--font-app-*` variables in `:root`.

---

## 3. Button

A shadcn-style button built on `class-variance-authority` + Radix `Slot`. Requires a `cn` helper (`clsx` + `tailwind-merge`).

### Base style
```
inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap
rounded-lg text-sm font-medium transition-colors duration-75
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cc0000]/40
focus-visible:ring-offset-2 focus-visible:ring-offset-white
disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50
dark:focus-visible:ring-offset-gray-900
[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.99]
```
Key traits: `rounded-lg` corners, `text-sm font-medium`, fast `75ms` color transitions, red focus ring (`#cc0000/40`), subtle `active:scale-[0.99]` press, auto-sized 16px icons.

### Variants
| Variant | Appearance |
|---------|-----------|
| `default` | Red fill `#cc0000`, white text, hover `#aa0000` |
| `destructive` | `red-600` fill, white text, hover `red-700` |
| `outline` | White bg, gray-300 border, gray-900 text, hover gray-50 |
| `secondary` | gray-50 bg, gray-200 border, gray-900 text, hover gray-100 |
| `ghost` | Transparent, gray-700 text, hover gray-100 bg |
| `link` | Red text `#cc0000`, underline on hover |

### Sizes
| Size | Classes |
|------|---------|
| `default` | `h-10 px-4 py-2` |
| `sm` | `h-9 rounded-md px-3 text-xs` |
| `lg` | `h-11 rounded-md px-8` |
| `icon` | `h-10 w-10` |

Defaults: `variant="default"`, `size="default"`.

### Full component

```tsx
import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils' // clsx + tailwind-merge

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cc0000]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-gray-900 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.99]',
  {
    variants: {
      variant: {
        default:
          'bg-[#cc0000] text-white shadow-sm hover:bg-[#aa0000] dark:bg-[#cc0000] dark:hover:bg-[#aa0000]',
        destructive:
          'bg-red-600 text-white shadow-sm hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700',
        outline:
          'border border-gray-300 bg-white text-gray-900 shadow-sm hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700',
        secondary:
          'border border-gray-200 bg-gray-50 text-gray-900 shadow-sm hover:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700',
        ghost:
          'text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800',
        link: 'text-[#cc0000] underline-offset-4 hover:underline hover:text-[#aa0000]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-md px-8',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp className={cn(buttonVariants({ variant, size }), className)} ref={ref} {...props} />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
```

### `cn` helper
```ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

---

## 4. Dependencies to install

```bash
npm install class-variance-authority clsx tailwind-merge \
  @radix-ui/react-slot lucide-react tw-animate-css
# + tailwindcss v4 and @tailwindcss/postcss as dev deps
```

## 5. Porting checklist
- [ ] Install dependencies above.
- [ ] Copy the theme CSS into `globals.css` (Tailwind v4 `@theme`/`@variant` syntax).
- [ ] Wire fonts (Inter / Newsreader / Geist Mono) and expose the `--font-app-*` variables on `<body>`.
- [ ] Add the dark-mode `.dark` class toggle (or reuse the blocking init script in `app/layout.tsx`).
- [ ] Drop in the `Button` component + `cn` helper.
- [ ] Use brand red `#cc0000` / hover `#aa0000` for primary actions.
