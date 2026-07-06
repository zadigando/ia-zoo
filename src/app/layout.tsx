import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ZOO AI — Automação de Cadastro de Produtos",
  description: "Automação inteligente de cadastro de produtos no ERP ConnectStore",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
