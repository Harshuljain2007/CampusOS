import femaleStudentAvatar from '../assets/images/female_student_avatar_1796726364269.jpg';
import maleStudentAvatar from '../assets/images/student_profile_avatar_1796715324408.jpg';
import { StudentGender } from '../types/campus';

export function getStudentAvatar(gender?: StudentGender): string {
  return gender === 'FEMALE' ? femaleStudentAvatar : maleStudentAvatar;
}

export function formatStudentGender(gender?: StudentGender): string {
  return gender === 'FEMALE' ? 'Female' : 'Male';
}

export { femaleStudentAvatar, maleStudentAvatar };
