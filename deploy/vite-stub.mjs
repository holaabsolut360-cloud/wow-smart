// Sustituto de Vite para el bundle de producción en cPanel.
// El servidor real solo llama a createServer cuando NODE_ENV no es production.
export async function createServer() {
  throw new Error("vite no está incluido en el bundle de producción");
}
