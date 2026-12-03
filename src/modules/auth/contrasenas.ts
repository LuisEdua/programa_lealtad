/**
 * Contraseñas: hash con bcrypt, contraseñas temporales aleatorias y reglas
 * para las contraseñas nuevas.
 *
 * Este archivo solo importa librerías (sin alias "@/") porque también lo usa
 * el script src/db/crear-admin.ts, que corre directamente con Node.
 */
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";

// Costo de bcrypt: cada +1 duplica el tiempo. 12 tarda ~250 ms, suficiente
// para frenar ataques de fuerza bruta sin hacer lento el login.
const COSTO_BCRYPT = 12;

// bcrypt solo usa los primeros 72 bytes; más que eso se ignoraría en silencio.
const MAX_BYTES = 72;
export const MIN_LARGO = 10;

export function hashContrasena(contrasena: string): Promise<string> {
  return bcrypt.hash(contrasena, COSTO_BCRYPT);
}

export function verificarContrasena(contrasena: string, hash: string): Promise<boolean> {
  return bcrypt.compare(contrasena, hash);
}

// Hash de una contraseña que nadie conoce. Cuando el correo no existe igual
// comparamos contra este hash, para que la respuesta tarde lo mismo y nadie
// pueda adivinar qué correos están registrados midiendo el tiempo.
let hashDeRelleno: string | undefined;
export function obtenerHashDeRelleno(): string {
  hashDeRelleno ??= bcrypt.hashSync(generarContrasenaTemporal(), COSTO_BCRYPT);
  return hashDeRelleno;
}

// Sin caracteres que se confunden al dictarlos o leerlos: 0/O, 1/l/I.
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/**
 * Contraseña temporal aleatoria. `randomInt` usa el generador criptográfico
 * del sistema (no Math.random, que es predecible).
 * 14 caracteres de 56 posibles ≈ 81 bits de entropía.
 */
export function generarContrasenaTemporal(largo = 14): string {
  let resultado = "";
  for (let i = 0; i < largo; i++) {
    resultado += ALFABETO[randomInt(ALFABETO.length)];
  }
  return resultado;
}

/** Datos de la persona que no deben aparecer en su contraseña. */
export type DatosPersonales = {
  email?: string | null;
  nombre?: string | null;
  dob?: string | null; // "YYYY-MM-DD"
};

// Contraseñas comunes que cumplen el largo mínimo pero se adivinan fácil.
const COMUNES = new Set([
  "1234567890",
  "0123456789",
  "qwertyuiop",
  "contraseña1",
  "contrasena1",
  "password123",
  "password1234",
  "abc1234567",
  "admin12345",
]);

/** Variantes de una fecha de nacimiento: 19800606, 06061980, 060680, 1980-06-06... */
function variantesDeFecha(dob: string): string[] {
  const [anio, mes, dia] = dob.split("-");
  if (!anio || !mes || !dia) return [];
  const anioCorto = anio.slice(2);
  return [
    `${anio}${mes}${dia}`,
    `${dia}${mes}${anio}`,
    `${mes}${dia}${anio}`,
    `${dia}${mes}${anioCorto}`,
    `${anioCorto}${mes}${dia}`,
  ];
}

/** Minúsculas y sin acentos, para que "López" y "lopez" cuenten como lo mismo. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Revisa una contraseña nueva. Devuelve el motivo del rechazo en español,
 * o null si es aceptable.
 */
export function validarNuevaContrasena(
  contrasena: string,
  datos: DatosPersonales = {},
): string | null {
  if (contrasena.length < MIN_LARGO) {
    return `Debe tener al menos ${MIN_LARGO} caracteres.`;
  }
  if (Buffer.byteLength(contrasena, "utf8") > MAX_BYTES) {
    return "Es demasiado larga (máximo 72 bytes).";
  }
  if (!/[A-Za-zÀ-ÿ]/.test(contrasena) || !/[0-9]/.test(contrasena)) {
    return "Debe incluir letras y números.";
  }

  const minusculas = normalizar(contrasena);
  const soloDigitos = contrasena.replace(/\D/g, "");

  if (COMUNES.has(minusculas)) {
    return "Es una contraseña demasiado común.";
  }
  if (/^(.)\1+$/.test(contrasena)) {
    return "No puede ser un solo carácter repetido.";
  }

  const usuarioCorreo = datos.email ? normalizar(datos.email.split("@")[0] ?? "") : "";
  if (usuarioCorreo.length >= 3 && minusculas.includes(usuarioCorreo)) {
    return "No puede contener tu correo.";
  }

  const partesNombre = normalizar(datos.nombre ?? "").split(/\s+/).filter((p) => p.length >= 3);
  if (partesNombre.some((parte) => minusculas.includes(parte))) {
    return "No puede contener tu nombre.";
  }

  if (datos.dob) {
    const fechaConGuiones = datos.dob;
    if (
      minusculas.includes(fechaConGuiones) ||
      variantesDeFecha(datos.dob).some((v) => soloDigitos.includes(v))
    ) {
      return "No puede contener tu fecha de nacimiento.";
    }
  }

  return null;
}
