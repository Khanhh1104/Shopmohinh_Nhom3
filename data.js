// Phân tách dữ liệu cấu hình vào một Global Object State
const AppState = {
    products: [],
    bankInfo: {},
    siteConfig: {},
    cart: [],
    currentUser: null,
    currentPage: 1,
    perPage: 10,
    currentGalleryImages: [],
    currentGalleryIndex: 0,
    currentBanner: 0,
    bannerInterval: null
};

// Dữ liệu mặc định nếu LocalStorage trống
const defaultProducts = [
    {"id":1,"name":"RX-78-2 Gundam","category":"HG","price":350000,"originalPrice":390000,"stock":12,"status":"available","images":["https://azgundam.com/wp-content/uploads/2020/11/ENTRY-GRADE-RX-78-2-AZGUNDAM.jpg","https://azgundam.com/wp-content/uploads/2020/11/ENTRY-GRADE-RX-78-2-AZGUNDAM-2.jpg","https://azgundam.com/wp-content/uploads/2020/11/ENTRY-GRADE-RX-78-2-AZGUNDAM-4.jpg"],"video":"","desc":"Mô hình Gundam HG 1/144 RX-78-2 Gundam - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~8 cm (bao gồm khiên và vai)\n• Kích thước trưng bày khuyến nghị: khoảng 15 × 12 × 18 cm (hộp/tủ kệ tối thiểu 29 × 22 × 4 cm khi gấp hộp hoặc không gian kệ 18 cm trở lên)\n• Chất liệu: Nhựa PS/PE cao cấp, lắp ráp không cần keo, an toàn với trẻ em\n• Đặc điểm: Mẫu Gundam kinh điển nhất dòng UC, dễ lắp ráp, phù hợp người mới bắt đầu và rèn luyện tính kiên nhẫn."},
    {"id":2,"name":"Freedom Gundam","category":"MG","price":950000,"originalPrice":1200000,"stock":32,"status":"available","images":["https://herogame.vn/upload/images/img_06_07_2025/mo-hinh-gundam-mg-1-100-zgmf-x20a-strike-freedom-gundam-full-burst-mode-bandai-1_929608_686a3d5f6dfcf1.17467915.webp"],"video":"","desc":"Mô hình Gundam MG 1/100 ZGMF-X10A Freedom Gundam - Bandai chính hãng\n• Chiều cao: ~18 cm (tỷ lệ 1/100)\n• Chiều ngang: ~24 cm (khi xòe đôi cánh Wing Binder)\n• Kích thước trưng bày khuyến nghị: khoảng 28 × 20 × 25 cm (nên kèm Action Base khi tạo dáng bay)\n• Chất liệu: Nhựa ABS/PS cao cấp với khung xương chi tiết và độ sắc nét cao\n• Đặc điểm: Thiết kế đôi cánh đặc trưng ấn tượng, biên độ khớp rộng, rèn luyện tính kiên nhẫn cho người chơi."},
    {"id":3,"name":"Unicorn Gundam","category":"MG","price":850000,"originalPrice":980000,"stock":23,"status":"available","images":["https://herogame.vn/upload/images/img_08_05_2024/mo-hinh-gundam-mg-1-100-rx-0-full-armor-unicorn-gundam-ver-ka-bandai-1_424509_663b35022d9010.90677788.jpg"],"video":"","desc":"Mô hình Gundam MG 1/100 RX-0 Unicorn Gundam - Bandai chính hãng\n• Chiều cao: ~19.5 cm (Unicorn Mode) / ~21.5 cm (Destroy Mode)\n• Chiều ngang: ~12 cm (bao gồm khiên và giáp vai)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 18 × 26 cm\n• Chất liệu: Nhựa ABS/PS cao cấp, chi tiết Psycho-Frame trong suốt sắc nét\n• Đặc điểm: Có thể biến hình giữa chế độ Unicorn và Destroy Mode, phù hợp trưng bày tủ kính và sưu tầm."},
    {"id":4,"name":"Strike Freedom","category":"PG","price":4200000,"originalPrice":6000000,"stock":3,"status":"available","images":["https://herogame.vn/upload/images/img_17_02_2024/mo-hinh-gundam-mgex-1-100-zgmf-x20a-strike-freedom-bandai-gdmg0028-1_222944_65d05fa452a9b5.88291114.jpg"],"video":"","desc":"Mô hình Gundam PG 1/60 ZGMF-X20A Strike Freedom Gundam - Bandai chính hãng\n• Chiều cao: ~30 cm (tỷ lệ 1/60)\n• Chiều ngang: ~45 cm (khi xòe toàn bộ hệ thống Super DRAGOON)\n• Kích thước trưng bày khuyến nghị: khoảng 50 × 30 × 42 cm (cần đế trưng bày chắc chắn)\n• Chất liệu: Nhựa cao cấp kết hợp chi tiết khung xương mạ vàng tinh xảo\n• Đặc điểm: Phiên bản cỡ lớn ấn tượng nhất dòng PG, nhiều khớp động, thích hợp làm tâm điểm bộ sưu tập."},
    {"id":5,"name":"Gundam Barbatos Lupus","category":"HG","price":450000,"originalPrice":450000,"stock":0,"status":"preorder","images":["https://herogame.vn/upload/images/img_17_12_2025/mo-hinh-gundam-mg-1-100-asw-g-08-gundam-barbatos-lupus-bandai-1_477340_69427f21aa9ad0.20367560.jpg"],"video":"","desc":"Mô hình Gundam HG 1/144 ASW-G-08 Gundam Barbatos Lupus - Bandai chính hãng\n• Chiều cao: ~13 cm (tỷ lệ 1/144)\n• Chiều ngang: ~9 cm (chưa tính vũ khí Sword-Mace)\n• Kích thước trưng bày khuyến nghị: khoảng 18 × 14 × 18 cm\n• Chất liệu: Nhựa PS/PE cao cấp, bền đẹp và an toàn với trẻ em\n• Đặc điểm: Phong cách cận chiến mạnh mẽ, khung Gundam Frame linh hoạt, dễ tạo dáng chiến đấu."},
    {"id":6,"name":"Sazabi Ver.Ka","category":"MG","price":2300000,"originalPrice":2600000,"stock":6,"status":"available","images":["https://gundamshop.vn/wp-content/uploads/2020/12/bf9edc731c7ed34f21cbae0fd4111766-600x600.jpg"],"video":"","desc":"Mô hình Gundam MG 1/100 MSN-04 Sazabi Ver.Ka - Bandai chính hãng\n• Chiều cao: ~23 cm (tỷ lệ 1/100, cỡ lớn hơn nhiều mẫu MG thông thường)\n• Chiều ngang: ~19 cm (bao gồm giáp vai và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 26 × 22 × 28 cm\n• Chất liệu: Nhựa cao cấp với nhiều mảng giáp nhiều lớp và decal nước Ver.Ka\n• Đặc điểm: Độ chi tiết cơ khí rất cao, thân hình hầm hố màu đỏ nổi bật, lý tưởng cho người chơi yêu thích lắp ráp chuyên sâu."},
    {"id":8,"name":"Wing Gundam Zero EW","category":"PG","price":6000000,"originalPrice":6800000,"stock":5,"status":"available","images":["https://herogame.vn/upload/images/img_03_07_2025/mo-hinh-gundam-mg-1-100-xxxg-00w0-wing-gundam-proto-zero-ew-bandai-1_509556_68663ed655b9b8.76033834.jpg"],"video":"","desc":"Mô hình Gundam PG 1/60 XXXG-00W0 Wing Gundam Zero EW - Bandai chính hãng\n• Chiều cao: ~30 cm (tỷ lệ 1/60)\n• Chiều ngang: ~50 cm (khi mở rộng đôi cánh thiên thần Zero)\n• Kích thước trưng bày khuyến nghị: khoảng 55 × 30 × 40 cm\n• Chất liệu: Nhựa cao cấp, chi tiết khung xương bên trong chắc chắn\n• Đặc điểm: Đôi cánh thiên thần biểu tượng cực kỳ nổi bật, độ chi tiết cao, rèn luyện tính kiên nhẫn cho người chơi."},
    {"id":9,"name":"Gundam Aerial","category":"HG","price":380000,"originalPrice":420000,"stock":27,"status":"available","images":["https://herogame.vn/upload/images/img_26_09_2025/mo-hinh-gundam-mgsd-xvx-016-gundam-aerial-bandai-1_778339_68d6330eb29998.41698112.webp"],"video":"","desc":"Mô hình Gundam HG 1/144 XVX-016 Gundam Aerial - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~9 cm (khi lắp kèm khiên Escutcheon)\n• Kích thước trưng bày khuyến nghị: khoảng 16 × 14 × 18 cm\n• Chất liệu: Nhựa PS/PE cao cấp kèm các chi tiết Shell Unit trong suốt sắc nét\n• Đặc điểm: Thiết kế hiện đại từ series The Witch from Mercury, khớp linh hoạt và dễ lắp ráp."},
    {"id":13,"name":"God Gundam","category":"RG","price":800000,"originalPrice":850000,"stock":44,"status":"available","images":["https://herogame.vn/upload/images/img_08_04_2025/mo-hinh-gundam-sd-sangoku-soketsuden-gan-ning-crossbone-bandai1_332669_67f4daef17c6c8.31413169.jpg"],"video":"","desc":"Mô hình Gundam RG 1/144 GF13-017NJII God Gundam - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~11 cm (khi mở cánh sau lưng Core Lander)\n• Kích thước trưng bày khuyến nghị: khoảng 18 × 15 × 18 cm\n• Chất liệu: Nhựa ABS/PS cao cấp với khung Advanced MS Joint siêu linh hoạt\n• Đặc điểm: Biên độ khớp võ thuật cực rộng, tạo được nhiều tư thế khó, đi kèm hiệu ứng vòng sáng sau lưng."},
    {"id":14,"name":"Tallgeese EW","category":"MG","price":1100000,"originalPrice":1200000,"stock":33,"status":"available","images":["https://herogame.vn/upload/images/img_10_04_2023/mo-hinh-gundam-rg-1-144-oz-00ms-tallgeese-ew-bandai-gdrg0004-1_694980_6434024a4565b8.18065750.jpg"],"video":"","desc":"Mô hình Gundam MG 1/100 OZ-00MS Tallgeese EW - Bandai chính hãng\n• Chiều cao: ~18 cm (tỷ lệ 1/100)\n• Chiều ngang: ~16 cm (bao gồm khiên và pháo Dober Gun)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 24 cm\n• Chất liệu: Nhựa PS/ABS cao cấp, tông màu trắng - đen thanh lịch và an toàn với trẻ em\n• Đặc điểm: Thiết kế giáp cổ điển gọn gàng kèm động cơ phản lực sau lưng, dễ phối dáng đứng và bay."},
    {"id":18,"name":"Sinanju Stein","category":"RG","price":1800000,"originalPrice":1900000,"stock":41,"status":"available","images":["https://herogame.vn/upload/images/img_01_01_2026/mo-hinh-gundam-hg-1-144-msn-06s-2-sinanju-stein-narrative-ver-bandai-1_518329_69561e7f731570.18530099.webp"],"video":"","desc":"Mô hình Gundam RG 1/144 MSN-06S-2 Sinanju Stein - Bandai chính hãng\n• Chiều cao: ~15.5 cm (tỷ lệ 1/144, cao hơn các mẫu RG thông thường)\n• Chiều ngang: ~12 cm (bao gồm giáp vai và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 22 cm\n• Chất liệu: Nhựa cao cấp với bề mặt giáp sắc nét và khung xương chi tiết\n• Đặc điểm: Tông màu trắng xám mạnh mẽ, dáng đứng cao lớn đầy uy lực khi trưng bày."},
    {"id":19,"name":"Perfect Strike Gundam","category":"PG","price":5500000,"originalPrice":5800000,"stock":22,"status":"available","images":["https://herogame.vn/upload/images/img_07_05_2024/mo-hinh-gundam-hg-1-144-r17-gat-x105-aqm-e-ym1-gat-x105-aqm-e-ym1-perfect-strike-gundam-bandai-1_138927_6639ce66b253a0.85635058.jpg"],"video":"","desc":"Mô hình Gundam PG 1/60 GAT-X105 Perfect Strike Gundam - Bandai chính hãng\n• Chiều cao: ~30 cm (tỷ lệ 1/60)\n• Chiều ngang: ~28 cm (bao gồm bộ trang bị Aile, Sword và Launcher)\n• Kích thước trưng bày khuyến nghị: khoảng 36 × 28 × 40 cm\n• Chất liệu: Nhựa cao cấp với độ sắc nét cao và nhiều phụ kiện vũ khí đi kèm\n• Đặc điểm: Kết hợp đầy đủ cả 3 bộ trang bị Strike, rất hoành tráng khi trưng bày trong tủ kính."},
    {"id":1774241246825,"name":"Gundam Delta Plus","category":"RG","price":1200000,"originalPrice":1400000,"stock":36,"status":"available","images":["https://herogame.vn/upload/images/img_04_02_2026/mo-hinh-gundam-mg-1-100-msn-001a1-delta-plus-bandai-1_473163_69830cfd5800e1.81755243.jpg"],"video":"","desc":"Mô hình Gundam RG 1/144 MSN-001A1 Delta Plus - Bandai chính hãng\n• Chiều cao: ~13.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~14 cm (khi mở cánh sau lưng)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 19 cm\n• Chất liệu: Nhựa ABS/PS cao cấp, màu xám xanh hiện đại và sắc nét\n• Đặc điểm: Thiết kế gọn gàng có thể biến hình sang dạng phi cơ Wave Rider, đẹp khi trưng bày kèm đế."},
    {"id":20,"name":"Zaku II F2 (E.F.S.F.)","category":"HG","price":350000,"originalPrice":380000,"stock":18,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Zaku+II+F2"],"video":"","desc":"Mô hình Gundam HG 1/144 MS-06F2 Zaku II F2 (E.F.S.F.) - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~8.5 cm (bao gồm giáp vai có gai và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 16 × 13 × 18 cm\n• Chất liệu: Nhựa PS/PE cao cấp, lắp ráp không cần keo\n• Đặc điểm: Biến thể Zaku II phiên bản Liên Bang Trái Đất nổi tiếng trong Stardust Memory, phụ kiện vũ khí đa dạng."},
    {"id":21,"name":"Geara Zulu","category":"HG","price":430000,"originalPrice":450000,"stock":14,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Geara+Zulu"],"video":"","desc":"Mô hình Gundam HG 1/144 AMS-129 Geara Zulu - Bandai chính hãng\n• Chiều cao: ~13.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~10 cm (bao gồm vai giáp lớn và súng trường)\n• Kích thước trưng bày khuyến nghị: khoảng 18 × 14 × 19 cm\n• Chất liệu: Nhựa PS/PE cao cấp, sắc nét\n• Đặc điểm: Mẫu mobile suit chủ lực của Neo Zeon trong Gundam Unicorn, dáng đứng chắc chắn và hầm hố."},
    {"id":22,"name":"Providence Gundam","category":"HG","price":320000,"originalPrice":350000,"stock":20,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Providence+Gundam"],"video":"","desc":"Mô hình Gundam HG 1/144 R13 Providence Gundam - Bandai chính hãng\n• Chiều cao: ~13 cm (tỷ lệ 1/144)\n• Chiều ngang: ~15 cm (tính cả hệ thống ba lô DRAGOON sau lưng)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 19 cm\n• Chất liệu: Nhựa PS/PE cao cấp, an toàn với trẻ em\n• Đặc điểm: Đối thủ cuối trong Gundam SEED, sở hữu bộ DRAGOON đặc trưng nổi bật khi trưng bày."},
    {"id":23,"name":"00 Raiser","category":"HG","price":490000,"originalPrice":540000,"stock":15,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+00+Raiser"],"video":"","desc":"Mô hình Gundam HG 1/144 GN-0000+GNR-010 00 Raiser - Bandai chính hãng\n• Chiều cao: ~13 cm (tỷ lệ 1/144)\n• Chiều ngang: ~16 cm (khi ghép cùng chiến cơ 0 Raiser)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 20 cm\n• Chất liệu: Nhựa PS/PE cao cấp kèm chi tiết trong suốt sắc nét\n• Đặc điểm: Có thể tách rời 00 Gundam và 0 Raiser hoặc hợp thể, biên độ khớp rất linh hoạt."},
    {"id":24,"name":"Unicorn Gundam 03 Phenex","category":"HG","price":650000,"originalPrice":720000,"stock":9,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Unicorn+03+Phenex"],"video":"","desc":"Mô hình Gundam HG 1/144 RX-0 Unicorn Gundam 03 Phenex (Destroy Mode) - Bandai chính hãng\n• Chiều cao: ~15 cm (tỷ lệ 1/144)\n• Chiều ngang: ~16 cm (khi lắp đôi Armed Armor DE)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 22 cm\n• Chất liệu: Nhựa PS/PE tông vàng nổi bật kết hợp Psycho-Frame xanh trong suốt\n• Đặc điểm: Thiết kế cực kỳ bắt mắt với 2 khiên lớn có đuôi ổn định sau lưng."},
    {"id":25,"name":"Aile Strike Gundam","category":"RG","price":580000,"originalPrice":600000,"stock":16,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Aile+Strike+Gundam"],"video":"","desc":"Mô hình Gundam RG 1/144 03 Aile Strike Gundam - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~17 cm (khi mở rộng cánh Aile Striker Pack)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 19 cm\n• Chất liệu: Nhựa ABS/PS cao cấp, khung xương Advanced MS Joint chi tiết\n• Đặc điểm: Độ chi tiết cao trong kích thước nhỏ gọn, kèm decal dán tăng tính cơ khí."},
    {"id":26,"name":"Zeta Gundam MSZ-006","category":"RG","price":700000,"originalPrice":760000,"stock":11,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Zeta+Gundam+MSZ-006"],"video":"","desc":"Mô hình Gundam RG 1/144 10 Zeta Gundam MSZ-006 - Bandai chính hãng\n• Chiều cao: ~13.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~14 cm (khi mở cánh sau lưng)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 20 cm\n• Chất liệu: Nhựa ABS/PS cao cấp với cơ chế khớp biến hình phức tạp\n• Đặc điểm: Có thể biến hình thành phi cơ Wave Rider ngay trên tỷ lệ 1/144."},
    {"id":27,"name":"Destiny Gundam","category":"RG","price":580000,"originalPrice":600000,"stock":19,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Destiny+Gundam"],"video":"","desc":"Mô hình Gundam RG 1/144 11 Destiny Gundam - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~19 cm (khi xòe đôi cánh sau lưng)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 20 cm\n• Chất liệu: Nhựa ABS/PS cao cấp, khung xương chi tiết và chắc chắn\n• Đặc điểm: Trang bị đầy đủ kiếm Arondight, pháo tầm xa và hiệu ứng bàn tay Palma Fiocina."},
    {"id":28,"name":"RX-93-v2 Hi-Nu Gundam","category":"RG","price":1450000,"originalPrice":1590000,"stock":7,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Hi-Nu+Gundam"],"video":"","desc":"Mô hình Gundam RG 1/144 36 RX-93-v2 Hi-Nu Gundam - Bandai chính hãng\n• Chiều cao: ~15.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~22 cm (khi xòe bộ Fin Funnel hai bên lưng)\n• Kích thước trưng bày khuyến nghị: khoảng 26 × 20 × 24 cm\n• Chất liệu: Nhựa ABS/PS cao cấp kết hợp chi tiết mạ ánh kim\n• Đặc điểm: Một trong những mẫu RG được đánh giá cao nhất nhờ thiết kế cơ khí tinh xảo và khớp siêu vững."},
    {"id":29,"name":"MSN-02 Zeong","category":"MG","price":1550000,"originalPrice":1690000,"stock":6,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=MG+MSN-02+Zeong"],"video":"","desc":"Mô hình Gundam MG 1/100 MSN-02 Zeong - Bandai chính hãng\n• Chiều cao: ~17.5 cm (chưa tính chân đế, tỷ lệ 1/100)\n• Chiều ngang: ~18 cm (thân hình không chân đặc trưng với giáp váy lớn)\n• Kích thước trưng bày khuyến nghị: khoảng 24 × 22 × 28 cm (kèm đế trưng bày)\n• Chất liệu: Nhựa ABS/PS cao cấp, chi tiết khung cơ khí bên trong sắc nét\n• Đặc điểm: Kèm dây dẫn tạo dáng 2 bàn tay bay (Wired Hand) cực kỳ ấn tượng."},
    {"id":30,"name":"Gundam Exia","category":"RG","price":620000,"originalPrice":680000,"stock":14,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Gundam+Exia"],"video":"","desc":"Mô hình Gundam RG 1/144 15 GN-001 Gundam Exia - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~11 cm (bao gồm GN Sword và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 18 × 14 × 18 cm\n• Chất liệu: Nhựa ABS/PS cao cấp kèm chi tiết lưỡi kiếm mạ chrome sáng bóng\n• Đặc điểm: Mẫu cận chiến thanh thoát của series Gundam 00 với đủ bộ Seven Swords."},
    {"id":31,"name":"Nu Gundam RX-93","category":"RG","price":1050000,"originalPrice":1150000,"stock":10,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Nu+Gundam+RX-93"],"video":"","desc":"Mô hình Gundam RG 1/144 32 RX-93 Nu Gundam - Bandai chính hãng\n• Chiều cao: ~15.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~14 cm (chưa tính Fin Funnel kéo dài bên trái)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 26 cm\n• Chất liệu: Nhựa ABS/PS cao cấp với khớp đa lớp linh hoạt\n• Đặc điểm: Dáng cao lớn, tỷ lệ cân đối và độ chi tiết vượt trội trong dòng RG."},
    {"id":32,"name":"Gundam Astray Red Frame","category":"RG","price":620000,"originalPrice":690000,"stock":17,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=RG+Astray+Red+Frame"],"video":"","desc":"Mô hình Gundam RG 1/144 19 MBF-P02 Gundam Astray Red Frame - Bandai chính hãng\n• Chiều cao: ~12.5 cm (tỷ lệ 1/144)\n• Chiều ngang: ~10 cm (chưa tính kiếm katana rút ra)\n• Kích thước trưng bày khuyến nghị: khoảng 18 × 14 × 18 cm\n• Chất liệu: Nhựa ABS/PS cao cấp, khung xương đỏ nổi bật\n• Đặc điểm: Kèm thanh katana Gerbera Straight mạ bạc tinh xảo, rất được ưa chuộng để tạo dáng võ sĩ."},
    {"id":33,"name":"Gundam Barbatos 1/100","category":"MG","price":1250000,"originalPrice":1380000,"stock":8,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=MG+Gundam+Barbatos"],"video":"","desc":"Mô hình Gundam MG 1/100 ASW-G-08 Gundam Barbatos - Bandai chính hãng\n• Chiều cao: ~18 cm (tỷ lệ 1/100)\n• Chiều ngang: ~13 cm (chưa tính chùy sắt Mace)\n• Kích thước trưng bày khuyến nghị: khoảng 24 × 18 × 24 cm\n• Chất liệu: Nhựa PS/ABS cao cấp với hệ thống piston thủy lực chuyển động thật\n• Đặc điểm: Tái hiện chi tiết khung xương Gundam Frame bên trong, cực kỳ linh hoạt và chắc chắn."},
    {"id":34,"name":"Gundam Dynames","category":"MG","price":1200000,"originalPrice":1320000,"stock":9,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=MG+Gundam+Dynames"],"video":"","desc":"Mô hình Gundam MG 1/100 GN-002 Gundam Dynames - Bandai chính hãng\n• Chiều cao: ~18 cm (tỷ lệ 1/100)\n• Chiều ngang: ~16 cm (khi lắp đôi khiên GN Full Shield)\n• Kích thước trưng bày khuyến nghị: khoảng 25 × 18 × 24 cm\n• Chất liệu: Nhựa PS/ABS cao cấp tông xanh lá đặc trưng\n• Đặc điểm: Chuyên gia bắn tỉa với khẩu GN Sniper Rifle dài và khả năng quỳ bắn chân thực."},
    {"id":35,"name":"Gundam Kyrios","category":"MG","price":1300000,"originalPrice":1420000,"stock":7,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=MG+Gundam+Kyrios"],"video":"","desc":"Mô hình Gundam MG 1/100 GN-003 Gundam Kyrios - Bandai chính hãng\n• Chiều cao: ~18.5 cm (tỷ lệ 1/100)\n• Chiều ngang: ~17 cm (bao gồm giáp vai và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 26 × 20 × 25 cm\n• Chất liệu: Nhựa PS/ABS cao cấp tông cam - trắng nổi bật\n• Đặc điểm: Có thể biến hình thành dạng chiến đấu cơ Flight Mode cực kỳ gọn đẹp."},
    {"id":36,"name":"Char's Zaku II 2.0","category":"MG","price":980000,"originalPrice":1080000,"stock":12,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=MG+Chars+Zaku+II"],"video":"","desc":"Mô hình Gundam MG 1/100 MS-06S Char's Zaku II Ver.2.0 - Bandai chính hãng\n• Chiều cao: ~17.5 cm (tỷ lệ 1/100)\n• Chiều ngang: ~12 cm (bao gồm khiên vai và sừng chỉ huy)\n• Kích thước trưng bày khuyến nghị: khoảng 22 × 18 × 22 cm\n• Chất liệu: Nhựa PS/ABS cao cấp với cơ chế ống năng lượng mềm sắc nét\n• Đặc điểm: Phiên bản Ver.2.0 có khung xương chi tiết và biên độ cử động vượt trội."},
    {"id":37,"name":"Gundam Calibarn","category":"HG","price":460000,"originalPrice":510000,"stock":21,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Gundam+Calibarn"],"video":"","desc":"Mô hình Gundam HG 1/144 X-EX01 Gundam Calibarn - Bandai chính hãng\n• Chiều cao: ~13 cm (tỷ lệ 1/144)\n• Chiều ngang: ~10 cm (chưa tính vũ khí Variable Rod Rifle)\n• Kích thước trưng bày khuyến nghị: khoảng 20 × 16 × 20 cm\n• Chất liệu: Nhựa PS/PE trắng ngọc trai kết hợp chi tiết Permet Score cầu vồng\n• Đặc điểm: Kèm đế trưng bày sẵn trong hộp, tạo dáng bay cùng chổi phản lực rất đẹp."},
    {"id":38,"name":"Gundam Schwarzette","category":"HG","price":420000,"originalPrice":460000,"stock":15,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=HG+Gundam+Schwarzette"],"video":"","desc":"Mô hình Gundam HG 1/144 MD-0064 Gundam Schwarzette - Bandai chính hãng\n• Chiều cao: ~13 cm (tỷ lệ 1/144)\n• Chiều ngang: ~11 cm (tính cả thanh đại kiếm Guardian)\n• Kích thước trưng bày khuyến nghị: khoảng 19 × 15 × 19 cm\n• Chất liệu: Nhựa PS/PE cao cấp tông trắng - đen tương phản mạnh\n• Đặc điểm: Thiết kế hiện đại từ The Witch from Mercury, dễ lắp ráp và lên dáng cực ngầu."},
    {"id":39,"name":"Gundam Mk-II (AEUG)","category":"PG","price":3900000,"originalPrice":4300000,"stock":3,"status":"available","images":["https://placehold.co/600x600/e2e8f0/0f172a?text=PG+Gundam+Mk-II+AEUG"],"video":"","desc":"Mô hình Gundam PG 1/60 RX-178 Gundam Mk-II (AEUG) - Bandai chính hãng\n• Chiều cao: ~30 cm (tỷ lệ 1/60)\n• Chiều ngang: ~20 cm (bao gồm giáp vai và khiên)\n• Kích thước trưng bày khuyến nghị: khoảng 32 × 24 × 38 cm\n• Chất liệu: Nhựa cao cấp kết hợp chi tiết khung kim loại và đèn LED mắt\n• Đặc điểm: Mẫu PG kinh điển có nhiều tấm giáp mở được để lộ khung xương cơ khí bên trong."}
];

const defaultBankInfo = {
    "name": "VietinBank - CN Hải Phòng - Hội Sở",
    "code": "ICB",
    "bin": "970415",
    "num": "105881088642",
    "owner": "BUI KHANH HOANG",
    "template": "compact2",
    "qr": "https://img.vietqr.io/image/ICB-105881088642-compact2.svg"
};

const defaultSiteConfig = {
    "primaryColor": "#0082e6",
    "bgStyle": "https://www.chromethemer.com/download/hd-wallpapers/gundam-7680x4320.jpg",
    "banners": [
        "https://herogame.vn/upload/images/img_06_07_2025/mo-hinh-gundam-mg-1-100-zgmf-x20a-strike-freedom-gundam-full-burst-mode-bandai-1_929608_686a3d5f6dfcf1.17467915.webp",
        "https://herogame.vn/upload/images/img_03_07_2025/mo-hinh-gundam-mg-1-100-xxxg-00w0-wing-gundam-proto-zero-ew-bandai-1_509556_68663ed655b9b8.76033834.jpg"
    ]
};

function safeLoadStorage(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null || raw === '') return fallback === null ? null : JSON.parse(JSON.stringify(fallback));
        const parsed = JSON.parse(raw);
        return parsed ?? (fallback === null ? null : JSON.parse(JSON.stringify(fallback)));
    } catch {
        return fallback === null ? null : JSON.parse(JSON.stringify(fallback));
    }
}

// Khởi tạo State
// Tự động cập nhật danh sách sản phẩm mặc định khi nâng cấp DATA_VERSION
const DATA_VERSION = 'v10';
(function ensureDataVersion() {
    try {
        const currentVer = localStorage.getItem('dataVersion');
        if (currentVer !== DATA_VERSION) {
            localStorage.setItem('products', JSON.stringify(defaultProducts));
            localStorage.setItem('dataVersion', DATA_VERSION);
        }
    } catch {}
})();

// Tự động đổi cấu hình MB Bank mặc định cũ trong LocalStorage sang VietinBank mới
const BANK_INFO_VERSION = 'v2-icb';
(function ensureBankInfoVersion() {
    try {
        const currentVer = localStorage.getItem('bankInfoVersion');
        if (currentVer !== BANK_INFO_VERSION) {
            const existingRaw = localStorage.getItem('bankInfo');
            let shouldUpdate = !existingRaw;
            if (existingRaw) {
                try {
                    const oldBank = JSON.parse(existingRaw);
                    const oldNum = String(oldBank?.num || '').replace(/\s+/g, '');
                    if (!oldNum || oldNum === '0334831376') shouldUpdate = true;
                } catch {
                    shouldUpdate = true;
                }
            }
            if (shouldUpdate) {
                localStorage.setItem('bankInfo', JSON.stringify(defaultBankInfo));
            }
            localStorage.setItem('bankInfoVersion', BANK_INFO_VERSION);
        }
    } catch {}
})();

AppState.products = safeLoadStorage('products', defaultProducts);
AppState.bankInfo = safeLoadStorage('bankInfo', defaultBankInfo);
AppState.siteConfig = safeLoadStorage('siteConfig', defaultSiteConfig);
AppState.cart = safeLoadStorage('cart', []);
AppState.currentUser = safeLoadStorage('currentUser', null);

// Cho phép ES Module (firestore-sync.js) truy cập trực tiếp State & dữ liệu mặc định
window.AppState = AppState;
window.defaultProducts = defaultProducts;
window.defaultBankInfo = defaultBankInfo;
