"use client";

// ============================================================
// Block registry.
//
// The block components and their editor behaviour live in ./kit,
// one file per family. This module is only the registration
// surface: it pulls them together into the `resolver` Craft.js
// mounts and the `BLOCK_LIST` the inserter shows, and re-exports
// them for the canvas. Adding a block means a new definition in
// ./kit and an entry here — the two registries are pinned by
// tests/unit/registration.test.ts.
// ============================================================

import { Element } from "@craftjs/core";
import type { ReactNode, ReactElement } from "react";
import {
  Type, Heading1, Image as ImageIcon, MousePointerClick, Columns as ColumnsIcon,
  Square, Minus, MoveVertical, HelpCircle, Mails, Link2, ShoppingBag, ShoppingCart, CreditCard,
  PackageSearch, Plus,
} from "lucide-react";

import { Section, Row, Card, ColumnDrop, Columns } from "./kit/containers";
import { Icon, Heading, Text, Button, ImageBlock } from "./kit/content";
import { Spacer, Divider, Faq, Form, LinkList } from "./kit/elements";
import { ProductGrid, CartSummary, CheckoutForm, ProductDetail, AddToCart } from "./kit/commerce";

export { Section, Row, Card, ColumnDrop, Columns } from "./kit/containers";
export { Icon, Heading, Text, Button, ImageBlock } from "./kit/content";
export { Spacer, Divider, Faq, Form, LinkList } from "./kit/elements";
export { ProductGrid, CartSummary, CheckoutForm, ProductDetail, AddToCart } from "./kit/commerce";

import { siteResolver, siteBlockList } from "./site/craft";

/* ---------------- registry ---------------- */

export const resolver = {
  ...siteResolver,
  Row,
  Icon,
  Card,
  Section,
  ColumnDrop,
  Heading,
  Text,
  Button,
  ImageBlock,
  Columns,
  Spacer,
  Divider,
  Faq,
  Form,
  // Registered under the manifest's block type ("Links"), not the component
  // name (LinkList), so resolver/VIEWS/BLOCK_SCHEMA keys all agree.
  Links: LinkList,
  // Commerce
  ProductGrid,
  CartSummary,
  CheckoutForm,
  ProductDetail,
  AddToCart,
};

export interface BlockDef {
  name: string;
  icon: ReactNode;
  make: () => ReactElement;
}

export const BLOCK_LIST: BlockDef[] = [
  ...siteBlockList,
  { name: "Heading", icon: <Heading1 size={15} />, make: () => <Heading /> },
  { name: "Text", icon: <Type size={15} />, make: () => <Text /> },
  { name: "Image", icon: <ImageIcon size={15} />, make: () => <ImageBlock /> },
  { name: "Button", icon: <MousePointerClick size={15} />, make: () => <Button /> },
  {
    name: "Columns",
    icon: <ColumnsIcon size={15} />,
    make: () => <Columns />,
  },
  {
    name: "Section",
    icon: <Square size={15} />,
    make: () => <Element is={Section} canvas />,
  },
  { name: "Spacer", icon: <MoveVertical size={15} />, make: () => <Spacer /> },
  { name: "Divider", icon: <Minus size={15} />, make: () => <Divider /> },
  { name: "FAQ", icon: <HelpCircle size={15} />, make: () => <Faq /> },
  { name: "Form", icon: <Mails size={15} />, make: () => <Form /> },
  { name: "Links", icon: <Link2 size={15} />, make: () => <LinkList /> },
  { name: "Products", icon: <ShoppingBag size={15} />, make: () => <ProductGrid /> },
  { name: "Cart", icon: <ShoppingCart size={15} />, make: () => <CartSummary /> },
  { name: "Checkout", icon: <CreditCard size={15} />, make: () => <CheckoutForm /> },
  { name: "Product", icon: <PackageSearch size={15} />, make: () => <ProductDetail /> },
  { name: "Add to cart", icon: <Plus size={15} />, make: () => <AddToCart /> },
];
