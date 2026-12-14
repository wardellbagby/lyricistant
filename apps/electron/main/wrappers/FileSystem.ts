import {
  existsSync,
  promises as fspromises,
  constants as fsconstants,
  readFileSync,
  writeFileSync,
  access,
} from 'fs';
import path from 'path';
import { app } from 'electron';
import { isText } from 'istextorbinary';

export interface FileSystem {
  writeFile: typeof fspromises.writeFile;
  readFile: typeof fspromises.readFile;
  writeFileSync: typeof writeFileSync;
  readFileSync: typeof readFileSync;
  existsSync: typeof existsSync;
  unlink: typeof fspromises.unlink;
  readdir: typeof fspromises.readdir;
  stat: typeof fspromises.stat;
  mkdir: typeof fspromises.mkdir;
  rename: typeof fspromises.rename;
  utimes: typeof fspromises.utimes;
  isReadable: (path: string) => Promise<boolean>;

  isText: typeof isText;
  getDataDirectory: typeof app.getPath;
  resolve: typeof path.resolve;
}

export class NodeFileSystem implements FileSystem {
  public writeFile = fspromises.writeFile;
  public readFile = fspromises.readFile;
  public writeFileSync = writeFileSync;
  public readFileSync = readFileSync;
  public existsSync = existsSync;
  public unlink = fspromises.unlink;
  public readdir = fspromises.readdir;
  public stat = fspromises.stat;
  public mkdir = fspromises.mkdir;
  public rename = fspromises.rename;
  public utimes = fspromises.utimes;
  public resolve = path.resolve;
  public isText = isText;

  public isReadable = (filePath: string) =>
    new Promise<boolean>((resolve) => {
      access(filePath, fsconstants.R_OK, (err) => {
        resolve(!err);
      });
    });
  public getDataDirectory = (...args: Parameters<typeof app.getPath>) =>
    path.resolve(app.getPath(...args));
}
