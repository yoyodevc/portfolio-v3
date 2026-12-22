import { useEffect, useState } from 'react';

// The current section is the last one whose top has passed the upper third of the screen.
export function useActive(ids: string[]) {
  const [active, setActive] = useState('');
  const list = ids.join(' ');
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let current = '';
      for (const id of list.split(' ')) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 3) current = id;
      setActive(current);
    };
    const queue = () => { raf ||= requestAnimationFrame(update); };
    update();
    addEventListener('scroll', queue, { passive: true });
    return () => { removeEventListener('scroll', queue); cancelAnimationFrame(raf); };
  }, [list]);
  return active;
}
