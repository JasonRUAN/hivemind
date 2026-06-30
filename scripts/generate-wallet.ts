/**
 * Generates a fresh Injective testnet wallet for the Hivemind fund.
 *
 *   pnpm gen:wallet
 *
 * Prints the address, private key and mnemonic, plus faucet instructions.
 * Paste the private key into `.env.local` as INJECTIVE_PRIVATE_KEY.
 */
import { PrivateKey, getDefaultSubaccountId } from "@injectivelabs/sdk-ts";

function main() {
  const { privateKey, mnemonic } = PrivateKey.generate();

  const injectiveAddress = privateKey.toBech32();
  const ethereumAddress = privateKey.toAddress().toHex();
  const privateKeyHex = privateKey.toPrivateKeyHex();
  const subaccountId = getDefaultSubaccountId(injectiveAddress);

  const line = "─".repeat(64);
  console.log(`\n${line}`);
  console.log("  HIVEMIND · 新建 Injective 测试网钱包");
  console.log(line);
  console.log(`  Injective 地址 : ${injectiveAddress}`);
  console.log(`  Ethereum 地址  : ${ethereumAddress}`);
  console.log(`  默认子账户     : ${subaccountId}`);
  console.log(line);
  console.log(`  私钥 (0x)      : ${privateKeyHex}`);
  console.log(`  助记词         : ${mnemonic}`);
  console.log(line);
  console.log("\n  下一步：");
  console.log("  1) 把私钥填入 .env.local：");
  console.log(`       INJECTIVE_PRIVATE_KEY=${privateKeyHex}`);
  console.log("  2) 到水龙头领取测试币（INJ 付 gas + USDC 作保证金）：");
  console.log("       https://testnet.faucet.injective.network/");
  console.log(`       地址：${injectiveAddress}`);
  console.log("  3) 在浏览器查看账户：");
  console.log(
    `       https://testnet.explorer.injective.network/account/${injectiveAddress}`,
  );
  console.log(
    "\n  ⚠️  这是测试网钱包，请勿存入真实资产；私钥仅用于本地 demo。\n",
  );
}

main();
