/**
 * Lit la cmap Unicode d’un TTF (formats 0 / 4 / 6 / 12).
 * Sert à la galerie DEV des polices : lister les glyphes réellement présents.
 */

function u16(view: DataView, offset: number): number {
    return view.getUint16(offset, false);
}

function i16(view: DataView, offset: number): number {
    return view.getInt16(offset, false);
}

function u32(view: DataView, offset: number): number {
    return view.getUint32(offset, false);
}

function parseFormat0(view: DataView, suboff: number): number[] {
    const codes: number[] = [];
    for (let c = 0; c < 256; c++) {
        if (view.getUint8(suboff + 6 + c) !== 0) codes.push(c);
    }
    return codes;
}

function parseFormat4(view: DataView, suboff: number): number[] {
    const segCount = u16(view, suboff + 6) / 2;
    const endCountOff = suboff + 14;
    const startCountOff = endCountOff + 2 * segCount + 2;
    const idDeltaOff = startCountOff + 2 * segCount;
    const idRangeOff = idDeltaOff + 2 * segCount;
    const codes: number[] = [];

    for (let s = 0; s < segCount; s++) {
        const start = u16(view, startCountOff + 2 * s);
        const end = u16(view, endCountOff + 2 * s);
        if (start === 0xffff) continue;
        const idDelta = i16(view, idDeltaOff + 2 * s);
        const idRange = u16(view, idRangeOff + 2 * s);
        for (let c = start; c <= end; c++) {
            let gid: number;
            if (idRange === 0) {
                gid = (c + idDelta) & 0xffff;
            } else {
                const gidIndex =
                    idRangeOff + 2 * s + idRange + 2 * (c - start);
                gid = u16(view, gidIndex);
                if (gid !== 0) gid = (gid + idDelta) & 0xffff;
            }
            if (gid !== 0) codes.push(c);
        }
    }
    return codes;
}

function parseFormat6(view: DataView, suboff: number): number[] {
    const first = u16(view, suboff + 6);
    const entryCount = u16(view, suboff + 8);
    const codes: number[] = [];
    for (let i = 0; i < entryCount; i++) {
        if (u16(view, suboff + 10 + i * 2) !== 0) codes.push(first + i);
    }
    return codes;
}

function parseFormat12(view: DataView, suboff: number): number[] {
    const nGroups = u32(view, suboff + 12);
    const codes: number[] = [];
    for (let g = 0; g < nGroups; g++) {
        const start = u32(view, suboff + 16 + g * 12);
        const end = u32(view, suboff + 20 + g * 12);
        for (let c = start; c <= end; c++) codes.push(c);
    }
    return codes;
}

function parseSubtable(view: DataView, suboff: number): number[] {
    const format = u16(view, suboff);
    if (format === 0) return parseFormat0(view, suboff);
    if (format === 4) return parseFormat4(view, suboff);
    if (format === 6) return parseFormat6(view, suboff);
    if (format === 12) return parseFormat12(view, suboff);
    return [];
}

/** Points de code Unicode présents dans le TTF, triés, hors contrôles. */
export function parseTtfCmap(buffer: ArrayBuffer): number[] {
    const view = new DataView(buffer);
    const numTables = u16(view, 4);
    let cmapOff = -1;
    for (let i = 0; i < numTables; i++) {
        const rec = 12 + i * 16;
        const tag = String.fromCharCode(
            view.getUint8(rec),
            view.getUint8(rec + 1),
            view.getUint8(rec + 2),
            view.getUint8(rec + 3)
        );
        if (tag === 'cmap') {
            cmapOff = u32(view, rec + 8);
            break;
        }
    }
    if (cmapOff < 0) return [];

    const numEnc = u16(view, cmapOff + 2);
    let chosen = -1;
    let fallback = -1;
    for (let i = 0; i < numEnc; i++) {
        const rec = cmapOff + 4 + i * 8;
        const platform = u16(view, rec);
        const encoding = u16(view, rec + 2);
        const suboff = cmapOff + u32(view, rec + 4);
        if (platform === 3 && (encoding === 1 || encoding === 10)) {
            chosen = suboff;
            if (encoding === 10) break;
        } else if (platform === 0 && chosen < 0) {
            chosen = suboff;
        } else if (fallback < 0) {
            fallback = suboff;
        }
    }
    const suboff = chosen >= 0 ? chosen : fallback;
    if (suboff < 0) return [];

    const unique = new Set(
        parseSubtable(view, suboff).filter((c) => c >= 32 && c !== 127)
    );
    return [...unique].sort((a, b) => a - b);
}

export function isLetterOrDigit(code: number): boolean {
    const ch = String.fromCodePoint(code);
    return /\p{L}|\p{N}/u.test(ch);
}
