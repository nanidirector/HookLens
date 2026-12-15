// Small shared React elements and presentation helpers.
export const h = React.createElement;
export const { useState, useRef, useEffect, useMemo } = React;

const paths = {
    inbox: 'M3 13 6 4h12l3 9v7H3z M3 13h5l1.5 3h5l1.5-3h5',
    graph: 'M4 20V9m6 11V4m6 16v-7m5 7H2',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    plus: 'M12 5v14M5 12h14',
    copy: 'M9 9h12v12H9z M15 5V3H3v12h2',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    send: 'm21 3-7 18-4-8-8-4zM10 13 21 3',
    settings: 'M4 7h8m4 0h4M4 17h3m4 0h9M12 5h4v4h-4zM7 15h4v4H7z',
    endpoint: 'M9 3 5 21M19 3l-4 18M3 9h18M2 15h18',
    search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
    menu: 'M4 6h16M4 12h16M4 18h16',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    refresh: 'M20 9a8 8 0 1 0 0 6M20 3v6h-6',
    code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
    compare: 'M4 7h16l-4-4m4 14H4l4 4',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
    pause: 'M8 5v14M16 5v14',
    play: 'M6 4v16l14-8z',
    check: 'm4 12 5 5L20 6',
    close: 'M5 5l14 14M19 5 5 19',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
    filter: 'M3 5h18l-7 8v6l-4 2v-8z',
    reset: 'M3 4v6h6M3.5 10A9 9 0 1 1 4 16',
    moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11',
    sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    spark: 'M12 3q-1 8-9 9 8 1 9 9 1-8 9-9-8-1-9-9',
    external: 'M14 4h6v6M20 4 9 15M9 5H4v15h15v-5'
};

export function icon(name, size = 17) {
    return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[name] }));
}

export function button(text, onClick, name, className = 'secondary', disabled = false) {
    return h('button', { type: 'button', className, disabled, onClick }, name && icon(name), text);
}

export function tool(text, onClick, name, disabled = false) {
    return h('button', { type: 'button', title: text, 'aria-label': text,
        className: 'tool', onClick, disabled }, icon(name));
}

export function pill(method) {
    return h('span', { className: 'method ' + method }, method);
}

export function status(code) {
    return h('span', { className: 'status s' + Math.floor(code / 100) }, code);
}

export function bytes(size) {
    return size < 1024 ? size + ' B' : (size / 1024).toFixed(1) + ' KB';
}

export function age(time) {
    const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(time)) / 1000));
    if (seconds < 10) return 'Just now';
    if (seconds < 60) return seconds + 's ago';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
    return Math.floor(seconds / 86400) + 'd ago';
}

export function download(record) {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hooklens-' + record.id + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
