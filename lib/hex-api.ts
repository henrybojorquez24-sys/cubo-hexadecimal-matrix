// HexProcessor.ts - API de manipulación Hexadecimal

export const HexAPI = {
  // Convierte un string o buffer a representación Hexadecimal
  encodeToHex: (input: string) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    return Array.from(data)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  },

  // Convierte una cadena Hexadecimal de vuelta a UTF-8
  decodeFromHex: (hexString: string) => {
    const cleanHex = hexString.replace(/\s+/g, '');
    const match = cleanHex.match(/.{1,2}/g);
    if (!match) return '';
    const bytes = new Uint8Array(
      match.map((byte) => parseInt(byte, 16))
    );
    const decoder = new TextDecoder();
    return decoder.decode(bytes);
  },

  // Valida si un string es Hexadecimal válido
  isHex: (str: string) => {
    const regex = /^[0-9a-fA-F]+$/;
    return regex.test(str);
  }
};
