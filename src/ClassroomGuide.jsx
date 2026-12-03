import { BookOpen, ChevronDown, FileText } from 'lucide-react';
import './classroomGuide.css';

export function ClassroomGuide() {
  return (
    <details className="classroom-guide">
      <summary><BookOpen size={18} aria-hidden="true" /><strong>세 화면으로 수업하는 법</strong><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="classroom-guide-body">
        <ol>
          <li><strong>교사 휴대폰에서 방 만들기</strong><p>교사로 입장해 수업 방을 만들고, 첫 학생이 들어오기 전에 개인·모둠 투자와 라운드 수를 정하세요. 4라운드는 모의 1년입니다.</p></li>
          <li><strong>교실 앞 PC에 공용 화면 띄우기</strong><p>휴대폰에서 온라인 방을 열고 ‘교실 앞 화면’의 10자리 코드를 확인하세요. 전자칠판 PC에서 같은 앱의 ‘교실 앞 화면 연결’을 눌러 교실 화면 코드를 입력하고 전체 화면으로 보세요.</p></li>
          <li><strong>학생은 자기 기기로 입장하기</strong><p>학생은 대기 중인 교실 앞 화면의 학생 QR을 찍거나 학생용 방 PIN을 입력합니다. 각자 학급 번호·별칭·숫자 6자리 개인 비밀번호를 정하고, 모둠전이면 모둠을 고릅니다.</p></li>
          <li><strong>휴대폰으로 장을 열고 결과 나누기</strong><p>입장 인원을 확인하고 ‘게임 시작’을 누르세요. 뉴스를 골라 공개하거나 뉴스 없이 장을 엽니다. 학생은 개인 화면에서 주문하고, 교실 앞에서는 공개 뉴스와 순위를 봅니다. 마감 후 선택 이유를 기록하고 토론하세요. 마지막 분기에는 개별 후기를 제출한 뒤 교사가 종합 CSV를 받습니다.</p></li>
        </ol>
        <p className="classroom-guide-tip">게스트 교사는 ‘교사 이어하기 코드’의 20자리를 보관하세요. 새 기기에서는 첫 화면의 ‘교사 코드로 이어하기’를 누르세요. 교사 계정으로 만든 방은 같은 계정으로 다시 로그인하면 됩니다. 교실 PC는 기존 교실 화면 코드로 다시 연결할 수 있습니다.</p>
        <a href="/classroom-guide.pdf" target="_blank" rel="noopener noreferrer"><FileText size={17} aria-hidden="true" />실제 화면으로 보는 수업 운영 안내 PDF</a>
      </div>
    </details>
  );
}
