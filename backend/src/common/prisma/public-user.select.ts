/** Campos de un usuario que se pueden exponer en las respuestas (sin password ni tokens). */
export const publicUserSelect = {
  id: true,
  name: true,
  lastname: true,
  email: true,
  code: true,
} as const;
