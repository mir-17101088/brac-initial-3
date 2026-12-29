// mapshaper ships no types. Only the programmatic entry point the geo step uses.
declare module 'mapshaper' {
  interface Mapshaper {
    /** Runs a command string over in-memory files; resolves to the output files by name. */
    applyCommands(
      commands: string,
      input?: Record<string, string | Uint8Array>,
    ): Promise<Record<string, Uint8Array | string>>;
  }
  const mapshaper: Mapshaper;
  export default mapshaper;
}
