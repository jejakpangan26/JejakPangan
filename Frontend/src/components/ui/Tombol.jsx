import { Link } from 'react-router-dom';
import { kelasTombol } from './kelas';

// `ke` -> tautan router, `href` -> tautan biasa, selain itu <button>.
export default function Tombol({ varian, ukuran, penuh, className, ke, href, type = 'button', children, ...sisa }) {
  const kelas = kelasTombol({ varian, ukuran, penuh, className });
  if (ke) {
    return (
      <Link to={ke} className={kelas} {...sisa}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={kelas} {...sisa}>
        {children}
      </a>
    );
  }
  return (
    <button type={type} className={kelas} {...sisa}>
      {children}
    </button>
  );
}
