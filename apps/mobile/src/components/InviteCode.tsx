import { create } from 'qrcode';
import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

export function InviteCode({ url }: { url: string }) {
    const { size, path } = useMemo(() => {
        const { modules } = create(url, { errorCorrectionLevel: 'M' });
        let path = '';
        for (let y = 0; y < modules.size; ++y) {
            for (let x = 0; x < modules.size; ++x) {
                if (modules.get(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
            }
        }
        return { path, size: modules.size + 8 };
    }, [url]);
    return <Svg width="100%" height={220} viewBox={`0 0 ${size} ${size}`} accessibilityLabel="게스트 초대 QR 코드">
        <Rect width={size} height={size} fill="white" />
        <Path d={path} fill="#162660" />
    </Svg>;
}
