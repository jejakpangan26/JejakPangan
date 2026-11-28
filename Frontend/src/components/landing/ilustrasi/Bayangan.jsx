// Bayangan lembut di bawah objek. Titik (0,0) = tanah tempat objek berdiri.
// Gradasi radial, bukan filter blur: objek ikut digeser parallax, dan filter
// SVG di grup yang bergerak dirender ulang tiap frame.
export default function Bayangan({ lebar = 40, tinggi = 6, x = 0 }) {
  return <ellipse cx={x} cy={0} rx={lebar / 2} ry={tinggi / 2} fill="url(#jp-gradasi-bayangan)" />;
}
