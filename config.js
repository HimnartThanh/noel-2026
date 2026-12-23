/**
 * ============================================================================
 * NOEL MAGIC 2026 — GÂU GỬI MEOW (config.js)
 * ============================================================================
 * Toàn bộ ảnh kỷ niệm (12 tấm), nhạc nền, 4 bảng màu cây thông, 5 thẻ voucher
 * đặc quyền kiểu vé pastel và lá thư Giáng Sinh đều nằm gọn trong file này.
 */

window.NOEL_CONFIG = {
  title: 'MERRY CHRISTMAS',
  heartText: 'I LOVE YOU',
  portraitImage: './photos/portrait.webp',
  copyright: 'Gâu gửi Meow • Noel 2026',

  // ==========================================================================
  // 1. 17 ẢNH & VIDEO NGẮN KỶ NIỆM CỦA GÂU & MEOW (Tự giữ đúng tỷ lệ gốc!)
  // ==========================================================================
  photos: [
    './photos/photo01.webp',
    './photos/photo02.webp',
    './photos/video01.mp4',
    './photos/photo03.webp',
    './photos/photo04.webp',
    './photos/video02.mp4',
    './photos/photo05.webp',
    './photos/photo06.webp',
    './photos/photo07.webp',
    './photos/video03.mp4',
    './photos/photo08.webp',
    './photos/photo09.webp',
    './photos/video04.mp4',
    './photos/photo10.webp',
    './photos/photo11.webp',
    './photos/video05.mp4',
    './photos/photo12.webp'
  ],

  // ==========================================================================
  // 2. DANH SÁCH NHẠC NỀN (Cây thông & ngôi sao tự nhấp nháy theo nhịp nhạc)
  // ==========================================================================
  playlist: [
    {
      title: 'Christmas Magic',
      src: './audio.mp3'
    }
  ],

  // ==========================================================================
  // 3. BẢNG MÀU CÂY THÔNG (Đổi khi giơ chữ V hoặc bấm nút Pháo Hoa / Bảng màu)
  // ==========================================================================
  themes: [
    {
      id: 'gold',
      name: 'Vàng Cổ Điển',
      primary: '#FFD77A',
      secondary: '#FF3B4E',
      ribbon: '#FFF2B2',
      star: '#FFE484',
      fog: '#080503',
      accentHex: '#F2CF7E'
    },
    {
      id: 'pine',
      name: 'Lá Thông Noel',
      primary: '#2ECC71',
      secondary: '#FF4757',
      ribbon: '#FFD700',
      star: '#FFF1A8',
      fog: '#030A06',
      accentHex: '#52E591'
    },
    {
      id: 'ice',
      name: 'Tuyết Băng Giá',
      primary: '#7CE8FF',
      secondary: '#E8F8FF',
      ribbon: '#A6D8FF',
      star: '#FFFFFF',
      fog: '#030812',
      accentHex: '#8DEAFF'
    },
    {
      id: 'rose',
      name: 'Hồng Ngọt Ngào',
      primary: '#FF85B3',
      secondary: '#FFD1DC',
      ribbon: '#FFE0A3',
      star: '#FFF0F6',
      fog: '#0E040A',
      accentHex: '#FF9BC2'
    }
  ],

  // ==========================================================================
  // 4. 5 THẺ VOUCHER ĐẶC QUYỀN (Thiết kế kiểu cuống vé pastel)
  // ==========================================================================
  gachaCards: [
    {
      id: 'voucher-mien-mang',
      badge: 'GIẢM 100% MẮNG',
      title: 'Thẻ Miễn Mắng',
      code: 'MIENMANG100',
      expiry: 'VÔ THỜI HẠN',
      usageNote: 'Chỉ được vỗ mung & dỗ ngọt',
      message:
        'Dùng khi Meow lỡ bướng hay làm nũng quá đà. Cấm mắng làm Meo khóc — chỉ được vỗ mung 1 cái nhẹ rồi dỗ ngọt ngay!'
    },
    {
      id: 'voucher-freeship',
      badge: 'FREESHIP 0Đ',
      title: 'Ship Đồ Ăn & Trà Sữa Hỏa Tốc',
      code: 'SHIP0D-GAU',
      expiry: 'VÔ THỜI HẠN',
      usageNote: 'Shipper Gâu mặp bao trọn gói',
      message:
        'Meow chốt món (trà sữa, ăn vặt hay quán ruột), Shipper Gâu mặp lập tức giao tận tay hoặc chở đi ăn bao trọn gói.'
    },
    {
      id: 'voucher-vip-pass',
      badge: 'VIP PASS',
      title: 'Túi Sưởi & Xoa Bóp',
      code: 'GOIOM-37C',
      expiry: 'VÔ THỜI HẠN',
      usageNote: 'Áp dụng mọi ngày mệt nhoài',
      message:
        'Đặc quyền bóp vai, sưởi tay lạnh và làm "gối ôm 37°C" cho Meo tựa vào xả stress sau ngày học hành/làm việc mệt nhoài.'
    },
    {
      id: 'voucher-full-quyen',
      badge: 'FULL QUYỀN',
      title: 'Chọn Kèo Hẹn Hò & Phó Nháy',
      code: 'DATE-FULL100',
      expiry: 'VÔ THỜI HẠN',
      usageNote: 'Chụp tới khi Meow ưng mới dừng',
      message:
        'Meo toàn quyền quyết lịch đi chơi. Gâu làm phó nháy có tâm 100%, khum ưng chụp khi Meow ưng thì dừng.'
    },
    {
      id: 'voucher-vo-han',
      badge: '∞ LẦN DÙNG',
      title: 'Ôm Chơm & Lắng Nghe Vô Hạn',
      code: 'OMCHOM-INF',
      expiry: 'MÃI MÃI',
      usageNote: 'Không giới hạn số lần dùng',
      message:
        'Bất cứ khi nào Meo thấy hông ổn hay muốn nhõng nhẽo: đổi ngay 1 cái ôm thật chặt, chơm má đầy pin & lắng nghe hết lòng.'
    }
  ],

  // ==========================================================================
  // 5. LÁ THƯ GIÁNG SINH GỬI MEOW
  // ==========================================================================
  letter: {
    eyebrow: 'THƯ GIÁNG SINH GỬI MEOW',
    greeting: 'Meow ơi,',
    paragraphs: [
      'Tới lượt Gâu gửi món quà nhỏ này cho Meow đây. Hôm 19/11 mở hộp bàn phím ra thấy cái mã QR mà Meow phải năn nỉ shop in bỏ vào, Gâu bật khóc luôn. Lúc đó đọc thiệp rồi mâu thuẫn nội tâm và xúc động quá mà quên khen Meow một câu cho đàng hoàng. Giờ Gâu xin phép khen bù nha: Meow có tâm lắm, từ việc chọn bàn phím ba chế độ, phối màu tới từng cái nút bấm trên trang web hôm bữa, Gâu nhìn là biết Meow thức khuya ngồi làm kỹ tới cỡ nào.',
      'Thật ra đêm đọc thư của Meow xong, Gâu ngồi nghĩ nhiều lắm. Nhất là đoạn Meow kể mấy lần hai đứa cãi nhau, Meow khóc tới sáng rồi đi làm vẫn phải gồng lên cười nói như không có chuyện gì, tối về lại khóc tiếp. Nghe tới đó Gâu thấy mình tệ ghê. Mấy lúc nóng lên Gâu hay nói giọng nặng nề, cứ nghĩ nói thẳng vậy cho rõ chuyện, ai ngờ lại làm Meow sợ tới mức trong người thấy không ổn cũng không dám mở lời, phải giấu đi hoặc nói lảng sang chuyện khác.',
      'Gâu xin lỗi Meow nhiều nha. Gâu không dám hứa mình sẽ biến thành người hiền khô sau một đêm, tại tính Gâu đôi khi vẫn còn hơi cộc. Nhưng Gâu hứa sẽ học cách chậm lại một nhịp, nghe Meow nói hết đã rồi mới lên tiếng. Nên sau này có chuyện gì ấm ức hay mệt quá không chịu nổi, Meow cứ nhắn thẳng cho Gâu biết. Đừng ôm một mình rồi thức trắng nữa. Cùng lắm Gâu chỉ vỗ mung một cái thôi, xong rồi dỗ mừ, Gâu hong mún Mew đau âu.',
      'Còn cái vụ Meow sợ mặp lên rồi Gâu chê, bỏ ngay suy nghĩ đó ra khỏi đầu giùm Gâu đi. Gâu thương Meow đâu có tính theo số ký trên cân. Thứ duy nhất làm Gâu lo là Meow ăn uống thất thường với thức khuya khóc lóc tới lúc đổ bệnh thôi. Meow có tròn lên thêm chút xíu ôm lại càng êm, chê chỗ nào mà chê.',
      'Thi cử bận rộn cũng qua rồi. Noel năm nay Gâu làm cây thông này với năm tấm phiếu đặc quyền giấu ở trong để Meow xài dần. Thèm trà sữa hay tự nhiên thấy tủi thân cần người dỗ, Meow cứ chụp màn hình cái phiếu gửi qua, Gâu có mặt liền. Mình cũng còn nợ nhau mấy buổi đi chơi bị lỡ từ hồi tháng Mười nữa, để Noel này đi bù cho đã nha.',
      'Giáng Sinh ấm áp nha Meow. Ngủ sớm một chút, bớt nghĩ linh tinh lại. Gâu thương Meow nhiều lắm.'
    ],
    date: '24/12/2026',
    signature: 'Gâu'
  }
};
