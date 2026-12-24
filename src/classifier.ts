export const categories = [
    "식비",
    "카페",
    "편의점",
    "주유비",
    "차량 유지비",
    "쇼핑",
    "생활용품",
    "미용",
    "의료·건강",
    "여가·취미",
    "구독",
    "교통비",
    "통신비",
    "기타",
    "미분류"
];

const rules: Record<string, string[]> = {

    주유비: [
        "주유소", "gs칼텍스", "sk에너지",
        "s-oil", "에쓰오일", "현대오일뱅크",
        "충전소"
    ],

    "차량 유지비": [
        "세차", "카센터", "정비소",
        "타이어", "스피드메이트",
        "블루핸즈", "주차장"
    ],

    편의점: [
        "gs25", "세븐일레븐",
        "이마트24", "미니스톱",
        "씨유", "편의점"
    ],

    카페: [
        "스타벅스", "메가커피",
        "컴포즈", "빽다방", "이디야",
        "투썸", "커피", "카페"
    ],

    식비: [
        "배달의민족", "요기요", "쿠팡이츠",
        "맥도날드", "롯데리아", "버거킹",
        "맘스터치", "김밥", "치킨",
        "식당", "국밥", "피자", "분식"
    ],

    생활용품: [
        "다이소", "주식회사아성",
        "아성다이소"
    ],

    미용: [
        "올리브영", "미용실",
        "헤어샵", "네일샵"
    ],

    "의료·건강": [
        "병원", "의원", "약국",
        "치과", "한의원"
    ],

    "여가·취미": [
        "steam", "스팀", "닌텐도",
        "메가박스", "cgv", "롯데시네마",
        "pc방"
    ],

    구독: [
        "netflix", "넷플릭스",
        "youtube", "유튜브",
        "spotify", "스포티파이",
        "openai", "chatgpt"
    ],

    교통비: [
        "택시", "카카오t", "코레일",
        "철도", "고속버스", "시외버스"
    ],

    통신비: [
        "skt", "sk텔레콤",
        "lg유플러스", "kt통신"
    ],

    쇼핑: [
        "쿠팡", "무신사", "네이버쇼핑",
        "알리익스프레스", "11번가",
        "g마켓", "옥션", "테무"
    ]
};

// 사용처 이름 정규화
export function normalizeMerchant(merchant: string): string {
    return merchant
        .normalize("NFKC")
        .toLowerCase()
        .replace(/\s+/g, "")
        .trim();
}

// 키워드 기반 분류
export function classifyMerchant(merchant: string): string {

    const normalized = normalizeMerchant(merchant);

    if (/^cu(?:$|[가-힣0-9])/.test(normalized)) {
        return "편의점";
    }

    for (const [category, keywords] of Object.entries(rules)) {

        if (
            keywords.some(keyword =>
                normalized.includes(
                    normalizeMerchant(keyword)
                )
            )
        ) {
            return category;
        }
    }

    return "미분류";
}

// 사용자별 분류 규칙 우선 적용
export async function resolveCategory(
    db: D1Database,
    userId: string,
    merchant: string
): Promise<string> {

    const normalized = normalizeMerchant(merchant);

    const row = await db.prepare(`
        WITH chosen AS (
            SELECT COALESCE((SELECT category FROM merchant_rules WHERE user_id=? AND merchant=?), ?) AS name
        )
        SELECT CASE WHEN EXISTS (
            SELECT 1 FROM custom_categories c WHERE c.user_id=? AND c.name=chosen.name AND c.archived=1
        ) THEN '미분류' ELSE chosen.name END AS category FROM chosen
    `).bind(userId, normalized, classifyMerchant(merchant), userId).first<{category:string}>();
    return row?.category ?? '미분류';
}
