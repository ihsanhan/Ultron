# Jarvis • SQL Beyin V1

Ayarlar → Beyin → OpenAI. API anahtarını yalnızca Mac'teki ekrandan girin.
Bağlantı testi yetki verilen GPT-6.2 Sol, GPT-6.2 Astra, GPT-5.5 ve daha eski
uyumlu modelleri sıralar. Önceden kaydedilmiş model otomatik değişmez; güçlü modeli
seçip test edip kaydedin. API kullanım ücreti ve model erişimi hesabınıza bağlıdır.
ChatGPT aboneliği API kullanımını kapsamaz. Bu sohbetin hafızası ve araçları otomatik aktarılmaz.

## SQL
Node 24+ yerleşik SQLite kullanır; ayrı SQL sunucusu veya paket gerekmez.
Dosya server/data/jarvis-memory.sqlite (çalışırken -wal ve -shm yan dosyaları olabilir).
Profil, kalıcı notlar ve konuşmalar tarih/cihaz ile saklanır.
İlk çalıştırmada önceki profile.json, memory.json ve state.json verileri tek işlemde
aktarılır, eski dosyalar silinmez. Daha önce kaybedilmiş geçmiş geri getirilemez.
Not sınırı 200 değildir. Ayarlar → Hakkımda ekranında gerçek SQL kayıt sayısını görebilirsiniz.
Model konuya uyan eski notlara erişir; hafiza_ara aracı eski kullanıcı mesajlarını
kelime bazlı arar. Vektör araması değildir. Sohbeti temizle SQL konuşmalarını siler,
profil ve notlara dokunmaz. Notu silmek eski sohbetlerdeki içeriği silmez.
Eski JSON dosyaları ve yedekler ayrıca silinmedikçe önceki verileri içerebilir.

## Gizlilik
SQL dosyası, kişisel veriler ve API anahtarları GitHub'a konmaz. Veritabanı dosya
izinleri kullanıcıyla sınırlandırılır; disk şifrelemesi için FileVault kullanın.
Model ilgili profil/konuşma/notları seçili sağlayıcıya gönderir. Şirket sırlarını,
parolaları ve API anahtarlarını sohbet metnine yazmayın.
Yedek için Jarvis'i Ctrl+C ile durdurun, server/data klasörünü (SQLite yan dosyaları
dahil) yerel şifreli yedeğe kopyalayın. Mac sürümünde erişim 127.0.0.1 ile sınırlandırılmıştır.
Ses sahibi tanıma, iPhone erişimi ve Adobe otomasyonu bu sürümün kapsamında değildir.

## Test
server klasöründe: npx tsx src/sql-memory-test.ts
