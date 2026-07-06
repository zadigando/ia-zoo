export type Role = "admin" | "operador" | "revisor" | "gestor";

export type Permission =
  | "lotes.criar"
  | "lotes.gerenciar"
  | "produtos.revisar"
  | "produtos.aprovar"
  | "produtos.enviar_erp"
  | "config.gerenciar"
  | "regras.gerenciar"
  | "relatorios.ver"
  | "relatorios.exportar"
  | "conhecimento.ver"
  | "conhecimento.editar"
  | "logs.ver";

const ALL_PERMISSIONS: Permission[] = [
  "lotes.criar",
  "lotes.gerenciar",
  "produtos.revisar",
  "produtos.aprovar",
  "produtos.enviar_erp",
  "config.gerenciar",
  "regras.gerenciar",
  "relatorios.ver",
  "relatorios.exportar",
  "conhecimento.ver",
  "conhecimento.editar",
  "logs.ver",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: ALL_PERMISSIONS,
  operador: [
    "lotes.criar",
    "lotes.gerenciar",
    "produtos.revisar",
    "produtos.aprovar",
    "produtos.enviar_erp",
    "relatorios.ver",
    "relatorios.exportar",
    "conhecimento.ver",
    "conhecimento.editar",
    "logs.ver",
  ],
  revisor: [
    "produtos.revisar",
    "produtos.aprovar",
    "produtos.enviar_erp",
    "relatorios.ver",
    "conhecimento.ver",
    "conhecimento.editar",
    "logs.ver",
  ],
  gestor: ["relatorios.ver", "relatorios.exportar", "conhecimento.ver", "logs.ver"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
