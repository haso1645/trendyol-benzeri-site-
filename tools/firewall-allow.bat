@echo off
rem SOFRA: Windows Guvenlik Duvari'nda 3000 (HTTP) ve 3443 (HTTPS) portlarina gelen baglantilara izin verir (yonetici olarak calisir)
netsh advfirewall firewall delete rule name="SOFRA Sunucusu (TCP 3000)" >nul 2>nul
netsh advfirewall firewall add rule name="SOFRA Sunucusu (TCP 3000)" dir=in action=allow protocol=TCP localport=3000 profile=private,domain >nul
netsh advfirewall firewall delete rule name="SOFRA Sunucusu (TCP 3443)" >nul 2>nul
netsh advfirewall firewall add rule name="SOFRA Sunucusu (TCP 3443)" dir=in action=allow protocol=TCP localport=3443 profile=private,domain >nul
exit /b 0
