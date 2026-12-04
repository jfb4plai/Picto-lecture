import { useEffect, useState } from 'react';

export const DysToggle = () => {
  const [on, setOn] = useState(() => localStorage.getItem('picto-dys') === '1');

  useEffect(() => {
    document.body.classList.toggle('dys', on);
    localStorage.setItem('picto-dys', on ? '1' : '0');
  }, [on]);

  return (
    <button type="button" className="dys-fab" aria-pressed={on} onClick={() => setOn(!on)}>
      Aa Lecture facilitée
    </button>
  );
};
