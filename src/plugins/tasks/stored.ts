/**
 * The files of a task, or of a reply, that its board won't take for their size (4 MB each on a board of this
 * machine's): kept under `.deictic/attachments`, each named by a `deictic.stored.N` label, `<name> <bytes>`. They're
 * the message's files like those on the board, to the page and to `deictic task` both, which read them through here.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { keptIn } from '#src/tools/kept.ts';

const FOLDER = 'attachments';
const LABEL = /^deictic\.stored\.\d+$/;
/** A name as deictic makes them. A label is anyone's on the board to write, so it never leads out of the folder. */
const VALUE = /^([\w-]+\.(\w+)) (\d+)$/;
const PREFIX = 'stored:';
const TYPES: Record<string, string> = {
  png: 'image/png',
  json: 'application/json',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  mp4: 'audio/mp4',
};

/** A file of a message's, on its board or stored here. */
export interface MessageFile {
  id: string;
  name: string;
  type: string;
  size: number;
}

/** Keeps a file, and answers what its label says. */
export function store(root: string, { name, data }: { name: string; data: Uint8Array }): string {
  mkdirSync(keptIn(root, FOLDER), { recursive: true });
  writeFileSync(keptIn(root, FOLDER, name), data);
  return `${name} ${data.length}`;
}

/** Everything a message has attached: the board's files, then those stored here, as its labels number them. */
export function filesWithStored(message: { labels: Record<string, string>; attachments: MessageFile[] }): MessageFile[] {
  const stored = Object.entries(message.labels).flatMap(([key, value]) => {
    const [, name, extension, size] = (LABEL.test(key) && VALUE.exec(value)) || [];
    if (name === undefined || extension === undefined) return [];
    return [{ id: PREFIX + name, name, type: TYPES[extension] ?? 'application/octet-stream', size: Number(size) }];
  });
  return [...message.attachments, ...stored];
}

/** Whether a file is stored here, not on the board. */
export const isStored = ({ id }: MessageFile) => id.startsWith(PREFIX);

/** A stored file's bytes, from the first of these `.deictic/` folders that has it. */
export function readStored({ name }: MessageFile, dirs: string[]): Uint8Array<ArrayBuffer> | undefined {
  const path = dirs.map((dir) => join(dir, FOLDER, name)).find((p) => existsSync(p));
  return path === undefined ? undefined : new Uint8Array(readFileSync(path));
}
