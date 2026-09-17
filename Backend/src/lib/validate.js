import { badRequest } from './errors.js';

// Menjalankan skema zod dan mengubah kegagalannya menjadi AppError 400 dengan
// daftar pesan yang bisa langsung ditampilkan ke pengguna.
//
// `details` sengaja berupa array objek { field, message }, bukan string biasa,
// supaya Frontend bisa menempelkan pesan error tepat di bawah input yang salah
// -- bukan menumpuk semuanya di satu banner di atas form.
export function parseOrThrow(schema, data, message = 'Data yang dikirim tidak valid') {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw badRequest(
      message,
      result.error.issues.map((i) => ({
        field: i.path.join('.') || '(root)',
        message: i.message,
      }))
    );
  }

  return result.data;
}
