import "server-only";
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";

function encryptionKey(){
 const value=process.env.PIXEL_CREDENTIALS_ENCRYPTION_KEY||"";
 if(!/^[a-f0-9]{64}$/i.test(value))throw new Error("Pixel credential encryption key is not configured.");
 return Buffer.from(value,"hex");
}
export function encryptPixelSecret(secret:string){
 const iv=randomBytes(12);
 const cipher=createCipheriv("aes-256-gcm",encryptionKey(),iv);
 const encrypted=Buffer.concat([cipher.update(secret,"utf8"),cipher.final()]);
 const tag=cipher.getAuthTag();
 return ["v1",iv.toString("hex"),tag.toString("hex"),encrypted.toString("hex")].join(":");
}
export function decryptPixelSecret(payload:string){
 const [version,ivHex,tagHex,cipherHex]=payload.split(":");
 if(version!=="v1"||!ivHex||!tagHex||!cipherHex)throw new Error("Stored pixel credential has an invalid format.");
 const decipher=createDecipheriv("aes-256-gcm",encryptionKey(),Buffer.from(ivHex,"hex"));
 decipher.setAuthTag(Buffer.from(tagHex,"hex"));
 return Buffer.concat([decipher.update(Buffer.from(cipherHex,"hex")),decipher.final()]).toString("utf8");
}
