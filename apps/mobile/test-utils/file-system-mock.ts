/**
 * ST-24 · a stand-in for expo-file-system (no native module in Jest): an in-memory folder tree.
 * `fs.files` maps a file's uri to the url it was downloaded from; `fs.failDownloads` makes the
 * next downloads fail as if the network dropped. Tests call resetFileSystem() in beforeEach.
 */
export const fs = {
  files: new Map<string, string>(),
  dirs: new Set<string>(),
  downloads: [] as string[],
  failDownloads: false,
};

export function resetFileSystem() {
  fs.files.clear();
  fs.dirs.clear();
  fs.downloads.length = 0;
  fs.failDownloads = false;
}

function join(parts: Array<string | { uri: string }>): string {
  return parts
    .map((p, i) => {
      const s = typeof p === 'string' ? p : p.uri;
      return i === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+|\/+$/g, '');
    })
    .join('/');
}

export class Directory {
  uri: string;
  constructor(...parts: Array<string | { uri: string }>) {
    this.uri = join(parts);
  }
  get exists() {
    return fs.dirs.has(this.uri);
  }
  create() {
    fs.dirs.add(this.uri);
  }
  delete() {
    fs.dirs.delete(this.uri);
    for (const uri of [...fs.files.keys()])
      if (uri.startsWith(`${this.uri}/`)) fs.files.delete(uri);
  }
}

export class File {
  uri: string;
  constructor(...parts: Array<string | { uri: string }>) {
    this.uri = join(parts);
  }
  get exists() {
    return fs.files.has(this.uri);
  }
  delete() {
    fs.files.delete(this.uri);
  }
  static downloadFileAsync = jest.fn(async (url: string, target: File) => {
    if (fs.failDownloads) throw new Error('Network request failed');
    fs.downloads.push(url);
    fs.files.set(target.uri, url);
    return target;
  });
}

export const Paths = {
  document: new Directory('file:///data/fizzix/files'),
  cache: new Directory('file:///data/fizzix/cache'),
};
